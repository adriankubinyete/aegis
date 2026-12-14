// Spike 4: minimal OIDC with jose: code + PKCE flow end to end, verified with plain jose + JWKS.
// Run: bun run spikes/04-oidc-jose-flow.ts   (creates and drops its own test database)
import { createLocalJWKSet, jwtVerify } from "jose";
import { Client, pkce, setup } from "../test/helpers";

const c = await setup();
const owner = await new Client(c.app).login("owner@falevox.com.br", "owner-password-123");
const cb = "http://localhost:4000/cb";
const app = (await owner.req("POST", "/admin/apps", { json: { slug: "spike", name: "Spike", redirectUris: [cb] } })).json();
const org = (await owner.req("POST", "/admin/orgs", { json: { slug: "spikeorg", name: "S" } })).json();
await owner.req("PUT", `/admin/orgs/${org.id}/apps/${app.id}`);
const role = (await owner.req("POST", `/admin/apps/${app.id}/roles`, { json: { name: "reader" } })).json();
const perm = (await owner.req("POST", `/admin/apps/${app.id}/permissions`, { json: { resource: "items", action: "read" } })).json();
await owner.req("PUT", `/admin/roles/${role.id}/permissions/${perm.id}`);
const u = await c.services.users.create({ email: "u@spike.test", name: "U" });
await c.services.credentials.setPassword(u.id, "spike-password-123");
const m = await c.services.orgs.addMember(org.id, u.id, "MEMBER");
await owner.req("PUT", `/admin/orgs/${org.id}/members/${m.id}/apps/${app.id}`, { json: { roleIds: [role.id] } });

const user = await new Client(c.app).login("u@spike.test", "spike-password-123");
const { verifier, challenge } = pkce();
const q = new URLSearchParams({
  client_id: app.clientId,
  redirect_uri: cb,
  response_type: "code",
  scope: "openid offline_access",
  state: "s",
  nonce: "n",
  code_challenge: challenge,
  code_challenge_method: "S256",
});
const code = new URL(String((await user.req("GET", `/authorize?${q}`)).headers.location)).searchParams.get("code")!;
const tok = (
  await new Client(c.app).req("POST", "/token", {
    form: { grant_type: "authorization_code", code, redirect_uri: cb, code_verifier: verifier, client_id: app.clientId },
  })
).json();
const jwks = createLocalJWKSet((await new Client(c.app).req("GET", "/jwks.json")).json());
const { payload, protectedHeader } = await jwtVerify(tok.access_token, jwks, { issuer: "https://auth.test", audience: app.clientId });
console.log({
  alg: protectedHeader.alg,
  typ: protectedHeader.typ,
  org: payload.org_slug,
  permissions: payload.permissions,
  hasRefresh: !!tok.refresh_token,
});
if (payload.permissions?.toString() !== "spike:items:read") process.exit(1);
await c.app.close();
process.exit(0);
