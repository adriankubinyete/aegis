import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { createLocalJWKSet, jwtVerify } from "jose";
import { authenticators, Client, type Ctx, giveAegis, newAuthenticator, pkce, setup } from "./helpers";

let c: Ctx, owner: Client;
const PW = "correct-horse-battery-1",
  CB = "http://localhost:4000/cb";
const OWNER = ["owner@example.com", "owner-password-123"] as const;
const f: Record<string, string> = {};
const ok = (r: { statusCode: number; body: string }, code = 200) => {
  expect(r.statusCode, r.body).toBe(code);
};
const newClient = () => new Client(c.app);
const errCode = (r: { json(): any }) => r.json().error.code;

async function mkUser(email: string, role: "OWNER" | "ADMIN" | "MEMBER" = "MEMBER", orgId = f.org!) {
  const u = await c.services.users.create({ email, name: email.split("@")[0]! });
  await c.services.credentials.setPassword(u.id, PW);
  const m = await c.services.orgs.addMember(orgId, u.id, role);
  ok(await owner.req("PUT", `/admin/orgs/${orgId}/members/${m.id}/apps/${f.appId}`, { json: { roleIds: [f.role] } }));
  return { userId: u.id, memberId: m.id };
}
/** password-only browser session (no automatic step-up) */
async function pwSession(email: string) {
  const cl = newClient();
  await cl.pageCsrf();
  const r = await cl.req("POST", "/login", { form: { email, password: PW, _csrf: cl.csrf } });
  expect(r.statusCode, r.body).toBe(303);
  return cl;
}
async function authorize(cl: Client, extra: Record<string, string> = {}) {
  const { challenge, verifier } = pkce();
  const q = new URLSearchParams({
    client_id: f.clientId!,
    redirect_uri: CB,
    response_type: "code",
    scope: "openid offline_access",
    state: "s",
    code_challenge: challenge,
    code_challenge_method: "S256",
    ...extra,
  });
  const r = await cl.req("GET", `/authorize?${q}`);
  return { r, verifier, url: r.headers.location ? new URL(String(r.headers.location), "https://auth.test") : null };
}
async function tokens(cl: Client, extra: Record<string, string> = {}) {
  const { url, verifier } = await authorize(cl, extra);
  const code = url!.searchParams.get("code");
  expect(code, String(url)).toBeTruthy();
  const r = await newClient().req("POST", "/token", {
    form: { grant_type: "authorization_code", code: code!, redirect_uri: CB, code_verifier: verifier, client_id: f.clientId! },
  });
  ok(r);
  const jwks = (await newClient().req("GET", "/jwks.json")).json();
  const at = (await jwtVerify(r.json().access_token, createLocalJWKSet(jwks), { issuer: "https://auth.test" })).payload as Record<
    string,
    any
  >;
  return { ...r.json(), at };
}
const refresh = (rt: string) =>
  newClient().req("POST", "/token", { form: { grant_type: "refresh_token", refresh_token: rt, client_id: f.clientId! } });

beforeAll(async () => {
  c = await setup();
  owner = await newClient().login(...OWNER);
  const app = await owner.req("POST", "/admin/apps", { json: { slug: "pkapp", name: "PK App", redirectUris: [CB] } });
  ok(app, 201);
  f.appId = app.json().id;
  f.clientId = app.json().clientId;
  const role = await owner.req("POST", `/admin/apps/${f.appId}/roles`, { json: { name: "user", delegable: true } });
  ok(role, 201);
  f.role = role.json().id;
  const org = await owner.req("POST", "/admin/orgs", { json: { slug: "pkorg", name: "PK Org" } });
  ok(org, 201);
  f.org = org.json().id;
  ok(await owner.req("PUT", `/admin/orgs/${f.org}/apps/${f.appId}`));
});
afterAll(async () => {
  await c.app.close();
});

describe("the second factor is optional", () => {
  test("access to Aegis alone does not demand one", async () => {
    const { userId } = await mkUser("free@pk.test");
    await giveAegis(c, userId, "admin");
    const cl = newClient();
    const s = await cl.req("POST", "/admin/session", { json: { email: "free@pk.test", password: PW } });
    ok(s);
    expect(s.json().mfa).toMatchObject({ required: false, passkeys: 0, totp: false });
    ok(await cl.req("GET", "/admin/apps"));
    const ssr = newClient();
    await ssr.pageCsrf();
    const page = await ssr.req("POST", "/login", {
      form: { email: "free@pk.test", password: PW, _csrf: ssr.csrf, return_to: "/console/" },
    });
    expect(page.statusCode).toBe(303);
    expect(page.headers.location).toBe("/console/");
    expect((await tokens(ssr)).at.acr).toBe("urn:aegis:acr:password");
  });

  test("the application, acr_values or the company still demand one from people with access to Aegis", async () => {
    const { userId } = await mkUser("asked@pk.test");
    await giveAegis(c, userId, "admin");
    const cl = await pwSession("asked@pk.test");
    const asked = async (extra: Record<string, string> = {}) => (await authorize(cl, extra)).url!.pathname;
    expect(await asked()).not.toBe("/login/stepup");
    expect(await asked({ acr_values: "urn:aegis:acr:mfa" })).toBe("/login/stepup");
    const demand = (path: string, requireMfa: boolean) => owner.req("PATCH", path, { json: { requireMfa } });
    for (const path of [`/admin/apps/${f.appId}`, `/admin/orgs/${f.org}`]) {
      ok(await demand(path, true));
      expect(await asked()).toBe("/login/stepup");
      ok(await demand(path, false));
    }
  });
});

describe("a company that demands a second factor", () => {
  test("a password-only session of a member is restricted until a passkey is enrolled", async () => {
    const email = "staff@example.com";
    const u = await c.services.users.create({ email, name: "staff" });
    await c.services.credentials.setPassword(u.id, PW);
    await giveAegis(c, u.id, ["health:read"]); // a route to try
    const strict = await owner.req("POST", "/admin/orgs", { json: { slug: "strictorg", name: "Strict Org" } });
    ok(strict, 201);
    ok(await owner.req("PATCH", `/admin/orgs/${strict.json().id}`, { json: { requireMfa: true } }));
    await c.services.orgs.addMember(strict.json().id, u.id, "MEMBER");

    const cl = newClient();
    const s = await cl.req("POST", "/admin/session", { json: { email, password: PW } });
    ok(s);
    expect(s.json().mfa).toEqual({ required: true, satisfied: false, passkeys: 0, totp: false, recoveryCodes: 0 });
    cl.csrf = s.json().csrfToken;
    const blocked = await cl.req("GET", "/admin/health");
    expect(blocked.statusCode).toBe(401);
    expect(errCode(blocked)).toBe("mfa_required");
    ok(await cl.req("GET", "/admin/session")); // own session still readable

    const a = newAuthenticator();
    await cl.stepUp(a); // registers the first passkey and upgrades the session
    const me = await cl.req("GET", "/admin/session");
    ok(me);
    expect(me.json().mfa).toEqual({ required: true, satisfied: true, passkeys: 1, totp: false, recoveryCodes: 0 });
    ok(await cl.req("GET", "/admin/health"));

    // from now on the password alone gives a restricted session that must confirm with the passkey (it cannot enroll another)
    const again = newClient();
    const s2 = await again.req("POST", "/admin/session", { json: { email, password: PW } });
    ok(s2);
    expect(s2.json().mfa).toMatchObject({ required: true, satisfied: false, passkeys: 1 });
    again.csrf = s2.json().csrfToken;
    expect(errCode(await again.req("GET", "/admin/health"))).toBe("mfa_required");
    expect((await again.req("POST", "/auth/stepup/options")).json().mode).toBe("authenticate");
    expect(errCode(await again.req("POST", "/me/passkeys/options"))).toBe("mfa_required");
    expect(errCode(await again.req("POST", "/me/totp/setup"))).toBe("mfa_required");
    const ssr = newClient();
    await ssr.pageCsrf();
    const page = await ssr.req("POST", "/login", { form: { email, password: PW, _csrf: ssr.csrf, return_to: "/console/" } });
    expect(page.statusCode).toBe(303);
    expect(page.headers.location).toBe("/login/stepup?return_to=%2Fconsole%2F");
    const stepPage = await ssr.req("GET", page.headers.location as string);
    expect(stepPage.body).toContain('class="card-row" data-passkey="stepup"');
    expect(stepPage.body).not.toContain("data-totp");
    // wrong password still looks like a wrong password (no account probing through mfa_required)
    expect((await newClient().req("POST", "/admin/session", { json: { email, password: "nope-nope-nope" } })).statusCode).toBe(401);

    const pk = await newClient().passkeyLogin(a);
    const pm = await pk.req("GET", "/admin/session");
    ok(pm);
    expect(pm.json().mfa.satisfied).toBe(true);
    // the last passkey cannot be removed (that would reopen enroll-on-password)
    const only = (await pk.req("GET", "/me/passkeys")).json()[0].id;
    expect((await pk.req("DELETE", `/me/passkeys/${only}`)).statusCode).toBe(409);
  });

  test("the test helper confirms with the passkey of who has one", async () => {
    await (await newClient().login("free@pk.test", PW)).enroll("free@pk.test");
    const s = await (await newClient().login("free@pk.test", PW)).req("GET", "/admin/session");
    ok(s);
    expect(s.json().mfa).toMatchObject({ required: true, satisfied: true });
    expect(authenticators.has("free@pk.test")).toBe(true);
  });
});

describe("passkey sign-in", () => {
  test("tokens from a passkey session carry amr hwk and acr phr", async () => {
    const { userId } = await mkUser("pk-user@pk.test");
    const cl = await pwSession("pk-user@pk.test");
    const pw = await tokens(cl);
    expect(pw.at).toMatchObject({ sub: userId, amr: ["pwd"], acr: "urn:aegis:acr:password" });

    const a = newAuthenticator();
    await cl.stepUp(a); // non-staff may enroll too
    const pk = await tokens(await newClient().passkeyLogin(a));
    expect(pk.at).toMatchObject({ sub: userId, amr: ["hwk", "user"], acr: "urn:aegis:acr:phr" });
  });

  test("assertions are single use and bound to origin, challenge kind and user handle", async () => {
    await mkUser("replay@pk.test");
    const a = newAuthenticator();
    await (await pwSession("replay@pk.test")).stepUp(a);
    const cl = newClient();
    await cl.pageCsrf();

    const opts = (await cl.req("POST", "/auth/passkey/options")).json();
    const resp = a.get(opts);
    ok(await cl.req("POST", "/auth/passkey/verify", { json: { response: resp } }));
    const replay = await cl.req("POST", "/auth/passkey/verify", { json: { response: resp } });
    expect(replay.statusCode).toBe(400);
    expect(errCode(replay)).toBe("passkey_failed");

    const o2 = (await cl.req("POST", "/auth/passkey/options")).json();
    expect(
      (await cl.req("POST", "/auth/passkey/verify", { json: { response: a.get(o2, { origin: "https://evil.test" }) } })).statusCode,
    ).toBe(400);

    const forged = a.get((await cl.req("POST", "/auth/passkey/options")).json());
    forged.response.userHandle = Buffer.from("someone-else").toString("base64url");
    expect((await cl.req("POST", "/auth/passkey/verify", { json: { response: forged } })).statusCode).toBe(400);

    // a step-up challenge of one session cannot be answered from another session
    const s1 = await pwSession("replay@pk.test"),
      s2 = await pwSession("replay@pk.test");
    const so = (await s1.req("POST", "/auth/stepup/options")).json();
    expect(so.mode).toBe("authenticate");
    expect((await s2.req("POST", "/auth/stepup/verify", { json: { response: a.get(so.options) } })).statusCode).toBe(400);
  });

  test("passkey login needs the login page CSRF token, and suspended users cannot sign in", async () => {
    const { userId } = await mkUser("susp@pk.test");
    const a = newAuthenticator();
    await (await pwSession("susp@pk.test")).stepUp(a);
    const cl = newClient();
    const opts = (await cl.req("POST", "/auth/passkey/options")).json();
    expect((await cl.req("POST", "/auth/passkey/verify", { json: { response: a.get(opts) } })).statusCode).toBe(403); // no CSRF
    await c.services.db.user.update({ where: { id: userId }, data: { status: "SUSPENDED" } });
    await expect(newClient().passkeyLogin(a)).rejects.toThrow("passkey login failed");
  });

  test("step-up keeps the session id, rotates the cookie and resets auth_time", async () => {
    await mkUser("rot@pk.test");
    const cl = await pwSession("rot@pk.test");
    const before = await tokens(cl);
    const oldCookie = cl.jar.get("__Host-aegis_sid")!;
    await Bun.sleep(1100);
    await cl.stepUp(newAuthenticator());
    expect(cl.jar.get("__Host-aegis_sid")).not.toBe(oldCookie);
    expect(await c.services.auth.resolve(oldCookie)).toBeNull();
    const after = await tokens(cl);
    expect(after.at.sid).toBe(before.at.sid);
    expect(after.at.amr).toEqual(["pwd", "hwk", "user"]);
    const id = (t: string) => JSON.parse(Buffer.from(t.split(".")[1]!, "base64url").toString());
    expect(id(after.id_token).auth_time).toBeGreaterThan(id(before.id_token).auth_time);
  });
});

describe("MFA policy on /authorize and refresh", () => {
  test("requireMfa on the application sends password sessions to step-up", async () => {
    const app = await owner.req("POST", "/admin/apps", { json: { slug: "strict", name: "Strict", redirectUris: [CB], requireMfa: true } });
    ok(app, 201);
    const strictRole = (await owner.req("POST", `/admin/apps/${app.json().id}/roles`, { json: { name: "u", delegable: true } })).json().id;
    ok(await owner.req("PUT", `/admin/orgs/${f.org}/apps/${app.json().id}`));
    const { memberId } = await mkUser("strict@pk.test");
    ok(await owner.req("PUT", `/admin/orgs/${f.org}/members/${memberId}/apps/${app.json().id}`, { json: { roleIds: [strictRole] } }));
    const cl = await pwSession("strict@pk.test");
    const q = { client_id: app.json().clientId };

    const none = await authorize(cl, { ...q, prompt: "none" });
    expect(none.url!.searchParams.get("error")).toBe("interaction_required");
    const r = await authorize(cl, q);
    expect(r.url!.pathname).toBe("/login/stepup");
    const back = r.url!.searchParams.get("return_to")!;
    expect(back.startsWith("/authorize?")).toBe(true);
    const page = await cl.req("GET", r.url!.pathname + r.url!.search);
    ok(page);
    expect(page.body).toContain("Verificação em duas etapas");
    expect(page.body).toContain("data-totp-setup");
    expect(page.body).toContain("/static/passkey.js");

    await cl.stepUp(newAuthenticator());
    const done = await cl.req("GET", back);
    expect(new URL(String(done.headers.location)).searchParams.get("code")).toBeTruthy();
  });

  test("changing the account at step-up forgets an organization that Aegis chose, not one the application asked for", async () => {
    await mkUser("swap@pk.test");
    const cl = await pwSession("swap@pk.test");
    const switchTo = async (extra: Record<string, string>) => {
      const { url } = await authorize(cl, { acr_values: "urn:aegis:acr:mfa", ...extra });
      expect(new URL(url!.searchParams.get("return_to")!, "http://x").searchParams.get("org")).toBe("pkorg"); // this account stays in it
      const page = (await cl.req("GET", url!.pathname + url!.search)).body;
      const href = /href="\/login\?return_to=([^"]+)">Trocar de conta/.exec(page)![1]!;
      return new URL(decodeURIComponent(href), "http://x").searchParams;
    };
    const chosen = await switchTo({});
    expect(chosen.get("org")).toBeNull();
    expect(chosen.get("client_id")).toBe(f.clientId!);
    expect((await switchTo({ org: "pkorg" })).get("org")).toBe("pkorg");
  });

  test("acr_values=urn:aegis:acr:mfa asks for a second factor even when no policy does", async () => {
    await mkUser("acr@pk.test");
    const cl = await pwSession("acr@pk.test");
    const r = await authorize(cl, { acr_values: "urn:aegis:acr:mfa" });
    expect(r.url!.pathname).toBe("/login/stepup");
    expect((await tokens(cl)).at.acr).toBe("urn:aegis:acr:password"); // without acr_values, password is enough here
  });

  test("turning requireMfa on for the org stops password refresh tokens at the next refresh", async () => {
    const org = await owner.req("POST", "/admin/orgs", { json: { slug: "flip", name: "Flip" } });
    ok(org, 201);
    ok(await owner.req("PUT", `/admin/orgs/${org.json().id}/apps/${f.appId}`));
    await mkUser("flip@pk.test", "MEMBER", org.json().id);
    const t = await tokens(await pwSession("flip@pk.test"));
    const r1 = await refresh(t.refresh_token);
    ok(r1);
    ok(await owner.req("PATCH", `/admin/orgs/${org.json().id}`, { json: { requireMfa: true } }));
    const r2 = await refresh(r1.json().refresh_token);
    expect(r2.statusCode).toBe(400);
    expect(r2.json().error).toBe("invalid_grant");
    expect(r2.json().error_description).toContain("Multi-factor");
  });
});

describe("/me/passkeys", () => {
  test("list, add, rename and remove follow the passkey-session rules", async () => {
    await mkUser("me@pk.test");
    const pw = await pwSession("me@pk.test");
    pw.csrf = (await pw.req("GET", "/admin/session")).json().csrfToken;
    // first passkey: a password session may enroll it
    const o = await pw.req("POST", "/me/passkeys/options");
    ok(o);
    const a = newAuthenticator();
    const add = await pw.req("POST", "/me/passkeys", { json: { response: a.create(o.json()), label: "Laptop" } });
    ok(add, 201);
    expect(add.json()).toMatchObject({ label: "Laptop", backedUp: false });
    expect(JSON.stringify(add.json())).not.toContain("publicKey");
    // enrolling upgraded that session; a new password session is restricted now and cannot add or remove passkeys
    expect((await pw.req("GET", "/admin/session")).json().mfa).toMatchObject({ required: true, satisfied: true, passkeys: 1 });
    const pw2 = await pwSession("me@pk.test");
    pw2.csrf = (await pw2.req("GET", "/admin/session")).json().csrfToken;
    expect(errCode(await pw2.req("POST", "/me/passkeys/options"))).toBe("mfa_required");
    expect(errCode(await pw2.req("DELETE", `/me/passkeys/${add.json().id}`))).toBe("mfa_required");
    expect(errCode(await pw2.req("GET", "/admin/orgs"))).toBe("mfa_required");

    const pk = await newClient().passkeyLogin(a);
    const o2 = await pk.req("POST", "/me/passkeys/options");
    ok(o2);
    expect(o2.json().excludeCredentials.map((x: any) => x.id)).toEqual([a.id]);
    const b = newAuthenticator();
    ok(await pk.req("POST", "/me/passkeys", { json: { response: b.create(o2.json()), label: "Phone" } }), 201);
    const dup = await pk.req("POST", "/me/passkeys", {
      json: { response: b.create((await pk.req("POST", "/me/passkeys/options")).json()), label: "Again" },
    });
    expect(dup.statusCode).toBe(409);

    const ren = await pk.req("PATCH", `/me/passkeys/${add.json().id}`, { json: { label: "Work laptop" } });
    ok(ren);
    expect(ren.json().label).toBe("Work laptop");
    ok(await pk.req("DELETE", `/me/passkeys/${add.json().id}`), 204);
    const list = await pk.req("GET", "/me/passkeys");
    ok(list);
    expect(list.json().map((p: any) => p.label)).toEqual(["Phone"]);
    // another user's passkey is invisible
    const other = await newClient().login(...OWNER);
    expect((await other.req("DELETE", `/me/passkeys/${list.json()[0].id}`)).statusCode).toBe(404);
  });

  test("the browser script is served as JavaScript (module scripts need a JS MIME type)", async () => {
    const r = await newClient().req("GET", "/static/passkey.js");
    ok(r);
    expect(String(r.headers["content-type"])).toContain("javascript");
    expect(r.body).toContain("parseRequestOptionsFromJSON");
  });

  test("ceremonies are counted and audited", async () => {
    const m = await newClient().req("GET", "/metrics", { headers: { authorization: `Bearer ${c.env.METRICS_TOKEN}` } });
    expect(m.body).toMatch(/aegis_passkey_ceremonies_total\{ceremony="login",result="success"\} [1-9]/);
    expect(m.body).toMatch(/aegis_passkey_ceremonies_total\{ceremony="stepup",result="failure"\} [1-9]/);
    expect(m.body).toMatch(/aegis_logins_total\{method="passkey",result="success"\} [1-9]/);
    const actions = (await c.services.db.auditEvent.findMany({ select: { action: true } })).map((e) => e.action);
    for (const a of ["passkey.register", "passkey.delete", "auth.stepup"]) expect(actions).toContain(a);
  });
});
