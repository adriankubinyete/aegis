// End-to-end proof against a running Aegis (default http://localhost:3000, seeded owner from .env):
//   bun examples/e2e.ts
// Run it against a THROWAWAY database: it enrolls a software passkey for the owner, after which the owner's
// password alone is refused, so a browser can no longer reach the console as that owner (see README "Known limits").
// Registers demo-app-a, creates an org + invited user, starts the demo app, drives a browser-like login.
import { spawn } from "bun";
import { SoftAuthenticator } from "../apps/aegis-idp/test/soft-authenticator";

const AEGIS = process.env.AEGIS_URL ?? "http://localhost:3000";
const OWNER = {
  email: process.env.SEED_OWNER_EMAIL ?? "owner@falevox.com.br",
  password: process.env.SEED_OWNER_PASSWORD ?? "change-me-please-123",
};
const sfx = Math.random().toString(36).slice(2, 7);

class Jar {
  c = new Map<string, string>();
  add(res: Response) {
    for (const s of res.headers.getSetCookie()) {
      const [kv] = s.split(";");
      const [k, ...v] = kv!.split("=");
      v.join("=") ? this.c.set(k!, v.join("=")) : this.c.delete(k!);
    }
  }
  get h() {
    return [...this.c].map(([k, v]) => `${k}=${v}`).join("; ");
  }
}

async function api(jar: Jar, csrf: string, method: string, path: string, body?: unknown) {
  const res = await fetch(AEGIS + path, {
    method,
    redirect: "manual",
    headers: { ...(body ? { "content-type": "application/json" } : {}), cookie: jar.h, "x-csrf-token": csrf },
    body: body ? JSON.stringify(body) : undefined,
  });
  jar.add(res);
  const json = await res.json().catch(() => null);
  if (!res.ok) throw new Error(`${method} ${path} -> ${res.status} ${JSON.stringify(json)}`);
  return json;
}

// The owner is a platform member, so the console needs a passkey session. A software passkey stands in for the
// owner's device; it is saved locally (gitignored) because after the first run the password alone is refused.
const PASSKEY_FILE = new URL("./.e2e-owner-passkey.json", import.meta.url);
const saved = await Bun.file(PASSKEY_FILE)
  .json()
  .catch(() => null);
const passkey = saved ? SoftAuthenticator.load(saved) : new SoftAuthenticator(new URL(AEGIS).origin, new URL(AEGIS).hostname);
const jar = new Jar();
const post = async (path: string, csrf: string, body?: unknown) => {
  const r = await fetch(AEGIS + path, {
    method: "POST",
    headers: { ...(body ? { "content-type": "application/json" } : {}), cookie: jar.h, "x-csrf-token": csrf },
    body: body ? JSON.stringify(body) : undefined,
  });
  jar.add(r);
  const json = await r.json().catch(() => null);
  return { ok: r.ok, status: r.status, json };
};
const csrfToken: string = await (async () => {
  const s = await post("/admin/session", "", OWNER);
  if (s.ok && s.json.mfa.satisfied) return s.json.csrfToken;
  if (s.ok) {
    // restricted session: enroll the first passkey through step-up
    const o = await post("/auth/stepup/options", s.json.csrfToken);
    const v = await post("/auth/stepup/verify", s.json.csrfToken, { response: passkey.create(o.json.options) });
    if (!v.ok) throw new Error(`passkey enrollment failed ${JSON.stringify(v.json)}`);
    await Bun.write(PASSKEY_FILE, JSON.stringify(passkey.save()));
    return v.json.csrfToken;
  }
  if (s.json?.error?.code !== "mfa_required" || !saved)
    throw new Error(`owner sign-in failed (${s.status}). If the owner enrolled a passkey elsewhere, this script cannot use it.`);
  const page = await fetch(`${AEGIS}/login`);
  jar.add(page);
  const csrf = /name="_csrf" value="([^"]+)"/.exec(await page.text())![1]!;
  const o = await post("/auth/passkey/options", csrf);
  const v = await post("/auth/passkey/verify", csrf, { response: passkey.get(o.json) });
  if (!v.ok) throw new Error(`passkey sign-in failed ${JSON.stringify(v.json)}`);
  await Bun.write(PASSKEY_FILE, JSON.stringify(passkey.save()));
  return v.json.csrfToken;
})();
const A = (m: string, p: string, b?: unknown) => api(jar, csrfToken, m, p, b);

const slug = `demo-a-${sfx}`;
const app = await A("POST", "/admin/apps", { slug, name: "Demo A", redirectUris: ["http://localhost:4000/callback"] });
const role = await A("POST", `/admin/apps/${app.id}/roles`, { name: "reader", delegable: true });
const perm = await A("POST", `/admin/apps/${app.id}/permissions`, { resource: "items", action: "read" });
await A("PUT", `/admin/roles/${role.id}/permissions/${perm.id}`);
const org = await A("POST", "/admin/orgs", { slug: `acme-${sfx}`, name: "Acme" });
await A("PUT", `/admin/orgs/${org.id}/apps/${app.id}`);
const email = `jane-${sfx}@acme.test`;
const inv = await A("POST", `/admin/orgs/${org.id}/invitations`, { email, orgRole: "MEMBER", roleIds: [role.id] });
const acc = await fetch(`${AEGIS}/invitations/accept`, {
  method: "POST",
  headers: { "content-type": "application/json" },
  body: JSON.stringify({ token: inv.token, name: "Jane", password: "jane-password-123" }),
});
if (!acc.ok) throw new Error(`accept failed ${await acc.text()}`);
console.log("fixture ready:", slug, email);

const demo = spawn(["bun", "examples/demo-app-a/server.ts"], {
  env: { ...process.env, AEGIS_CLIENT_ID: app.clientId, AEGIS_ISSUER: AEGIS },
  stdout: "inherit",
  stderr: "inherit",
});
await Bun.sleep(800);
try {
  const aegisJar = new Jar(),
    demoJar = new Jar();
  let url = "http://localhost:4000/login";
  for (let hop = 0; hop < 12; hop++) {
    const isAegis = new URL(url).port === "3000";
    const j = isAegis ? aegisJar : demoJar;
    const res = await fetch(url, { redirect: "manual", headers: { cookie: j.h } });
    j.add(res);
    const loc = res.headers.get("location");
    if (loc) {
      url = new URL(loc, url).toString();
      console.log(`  ${res.status} -> ${url.slice(0, 90)}`);
      continue;
    }
    const text = await res.text();
    if (isAegis && url.includes("/login")) {
      // render form -> submit credentials
      const csrf = /name="_csrf" value="([^"]+)"/.exec(text)![1]!;
      const returnTo = new URL(url).searchParams.get("return_to")!;
      const post = await fetch(`${AEGIS}/login`, {
        method: "POST",
        redirect: "manual",
        headers: { "content-type": "application/x-www-form-urlencoded", cookie: aegisJar.h },
        body: new URLSearchParams({ email, password: "jane-password-123", return_to: returnTo, _csrf: csrf }),
      });
      aegisJar.add(post);
      url = new URL(post.headers.get("location")!, AEGIS).toString();
      console.log("  login ok ->", url.slice(0, 60));
      continue;
    }
    console.log("final:", text);
    const out = JSON.parse(text);
    if (out.permissions?.[0] !== `${slug}:items:read` || out.org !== `acme-${sfx}`) throw new Error("unexpected claims");
    console.log("OK: demo app received org-scoped claims");
    break;
  }
} finally {
  demo.kill();
}
