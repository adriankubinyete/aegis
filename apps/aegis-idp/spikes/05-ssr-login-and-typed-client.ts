// Spike 5: SSR login page + typed OpenAPI client (openapi-fetch over packages/contracts types) for the React admin.
// Run: bun run spikes/05-ssr-login-and-typed-client.ts

import type { paths } from "@aegis/contracts";
import createClient from "openapi-fetch";
import { newAuthenticator, setup } from "../test/helpers";

const c = await setup();
await c.app.listen({ port: 0, host: "127.0.0.1" });
const base = `http://127.0.0.1:${(c.app.server.address() as { port: number }).port}`;

const page = await (await fetch(`${base}/login`)).text();
const hasForm = /<form method="post" action="\/login">/.test(page) && /name="_csrf"/.test(page);

const jar = new Map<string, string>(); // merge cookies: step-up rotates the session cookie only
const api = createClient<paths>({
  baseUrl: base,
  fetch: async (req) => {
    const r = new Request(req);
    if (jar.size) r.headers.set("cookie", [...jar].map(([k, v]) => `${k}=${v}`).join("; "));
    const res = await fetch(r);
    for (const sc of res.headers.getSetCookie()) {
      const [k, ...v] = sc.split(";")[0]!.split("=");
      jar.set(k!, v.join("="));
    }
    return res;
  },
});
const login = await api.POST("/admin/session", { body: { email: "owner@falevox.com.br", password: "owner-password-123" } });
const csrf = login.data!.csrfToken;
// the owner is a platform member: the password session is restricted until it enrolls a passkey (step-up)
const passkey = newAuthenticator();
const so = await api.POST("/auth/stepup/options", { headers: { "x-csrf-token": csrf } });
const up = await api.POST("/auth/stepup/verify", {
  body: { response: passkey.create(so.data!.options as never) as never },
  headers: { "x-csrf-token": csrf },
});
const orgs = await api.GET("/admin/orgs"); // typed: data is Org[]
const csrf2 = up.data!.csrfToken;
const created = await api.POST("/admin/orgs", { body: { slug: "typed", name: "Typed" }, headers: { "x-csrf-token": csrf2 } });
const dup = await api.POST("/admin/orgs", { body: { slug: "typed", name: "Typed" }, headers: { "x-csrf-token": csrf2 } });
console.log({
  ssrLoginForm: hasForm,
  loginOk: !!login.data,
  restricted: login.data?.mfa.satisfied === false,
  steppedUp: !!up.data,
  orgsListed: orgs.data?.length,
  created: created.response.status,
  duplicateError: dup.error?.error.code,
});
if (!hasForm || !login.data || !up.data || created.response.status !== 201 || dup.error?.error.code !== "conflict") process.exit(1);
await c.app.close();
process.exit(0);
