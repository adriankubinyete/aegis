import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { createHash } from "node:crypto";
import { Secret, TOTP } from "otpauth";
import { Client, type Ctx, giveAegis, newAuthenticator, pkce, setup } from "./helpers";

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
const codeOf = (secret: string, offset = 0) =>
  new TOTP({ secret: Secret.fromBase32(secret) }).generate({ timestamp: Date.now() + offset * 30_000 });

async function mkUser(email: string) {
  const u = await c.services.users.create({ email, name: email.split("@")[0]! });
  await c.services.credentials.setPassword(u.id, PW);
  const m = await c.services.orgs.addMember(f.org!, u.id, "MEMBER");
  ok(await owner.req("PUT", `/admin/orgs/${f.org}/members/${m.id}/apps/${f.appId}`, { json: { roleIds: [f.role] } }));
  return u.id;
}
async function pwSession(email: string) {
  const cl = newClient();
  await cl.pageCsrf();
  const r = await cl.req("POST", "/login", { form: { email, password: PW, _csrf: cl.csrf } });
  expect(r.statusCode, r.body).toBe(303);
  cl.csrf = (await cl.req("GET", "/admin/session")).json().csrfToken;
  return cl;
}
/** authenticator app on a fresh password session (previous step's code, so steps 0 and +1 stay usable) */
async function enrollTotp(email: string) {
  const cl = await pwSession(email);
  const s = (await cl.req("POST", "/me/totp/setup")).json();
  const r = await cl.req("POST", "/auth/stepup/totp", { json: { code: codeOf(s.secret, -1) } });
  ok(r);
  cl.csrf = r.json().csrfToken;
  return { cl, secret: s.secret as string, redirect: r.json().redirect as string };
}
const useCode = (cl: Client, code: string) => cl.req("POST", "/auth/stepup/recovery", { json: { code } });
async function tokens(cl: Client) {
  const { challenge, verifier } = pkce();
  const q = new URLSearchParams({
    client_id: f.clientId!,
    redirect_uri: CB,
    response_type: "code",
    scope: "openid offline_access",
    state: "s",
    code_challenge: challenge,
    code_challenge_method: "S256",
  });
  const loc = new URL(String((await cl.req("GET", `/authorize?${q}`)).headers.location), "https://auth.test");
  const r = await newClient().req("POST", "/token", {
    form: {
      grant_type: "authorization_code",
      code: loc.searchParams.get("code")!,
      redirect_uri: CB,
      code_verifier: verifier,
      client_id: f.clientId!,
    },
  });
  ok(r);
  return { ...r.json(), at: JSON.parse(Buffer.from(r.json().access_token.split(".")[1], "base64url").toString()) };
}

beforeAll(async () => {
  c = await setup();
  owner = await newClient().login(...OWNER);
  const app = await owner.req("POST", "/admin/apps", { json: { slug: "recapp", name: "Rec App", redirectUris: [CB] } });
  ok(app, 201);
  f.appId = app.json().id;
  f.clientId = app.json().clientId;
  const role = await owner.req("POST", `/admin/apps/${f.appId}/roles`, { json: { name: "user", delegable: true } });
  f.role = role.json().id;
  const org = await owner.req("POST", "/admin/orgs", { json: { slug: "recorg", name: "Rec Org" } });
  f.org = org.json().id;
  ok(await owner.req("PUT", `/admin/orgs/${f.org}/apps/${f.appId}`));
});
afterAll(async () => {
  await c.app.close();
});

describe("recovery codes", () => {
  test("after the first factor the step-up goes to the codes page; codes need a factor and are replaced on regenerate", async () => {
    await mkUser("first@rec.test");
    const none = await pwSession("first@rec.test");
    expect(errCode(await none.req("POST", "/me/recovery-codes"))).toBe("conflict"); // no factor yet

    const cl = await pwSession("first@rec.test");
    const o = (await cl.req("POST", "/auth/stepup/options")).json();
    expect(o.mode).toBe("register");
    const v = await cl.req("POST", "/auth/stepup/verify", { json: { response: newAuthenticator().create(o.options), return_to: "/x" } });
    ok(v);
    expect(v.json().redirect).toBe("/login/recovery-codes?return_to=%2Fx");
    cl.csrf = v.json().csrfToken;
    const page = await cl.req("GET", v.json().redirect);
    ok(page);
    expect(page.body).toContain("/static/recovery.js");
    expect(page.body).toContain('href="/x"');
    // copy all, download, and a warning for who leaves with neither; the way on is locked until the codes are there
    for (const t of ["Códigos de Recuperação", "Copiar", "Baixar", "Você ainda não copiou nem baixou os códigos."])
      expect(page.body).toContain(t);
    expect(page.body).toMatch(/data-recovery-continue aria-disabled="true">Já salvei os códigos/);

    const g1 = await cl.req("POST", "/me/recovery-codes");
    ok(g1);
    const codes: string[] = g1.json().codes;
    expect(codes).toHaveLength(10);
    // Crockford base32 (no I, L, O, U): 12 characters, 60 random bits
    for (const code of codes) expect(code).toMatch(/^[0-9A-HJKMNP-TV-Z]{4}-[0-9A-HJKMNP-TV-Z]{4}-[0-9A-HJKMNP-TV-Z]{4}$/);
    expect(new Set(codes).size).toBe(10);
    expect((await cl.req("GET", "/me/recovery-codes")).json()).toEqual({ remaining: 10 });
    const rows = await c.services.db.recoveryCode.findMany({ where: { codeHash: { in: codes } } });
    expect(rows).toHaveLength(0); // stored hashed, never plain

    const g2 = await cl.req("POST", "/me/recovery-codes");
    ok(g2);
    const restricted = await pwSession("first@rec.test");
    expect(errCode(await useCode(restricted, codes[0]!))).toBe("recovery_failed"); // old set is gone
    expect(errCode(await restricted.req("POST", "/me/recovery-codes"))).toBe("mfa_required"); // generating needs the passkey
    ok(await useCode(restricted, g2.json().codes[0]));
  });

  test("a code signs in at level mfa once, and lets the user replace lost factors", async () => {
    await mkUser("lost@rec.test");
    const { cl: setupSession, secret } = await enrollTotp("lost@rec.test");
    // add a passkey too (allowed: the session proved the authenticator code), then the codes
    const o = (await setupSession.req("POST", "/auth/stepup/options")).json();
    ok(await setupSession.req("POST", "/auth/stepup/verify", { json: { response: newAuthenticator().create(o.options) } }));
    setupSession.csrf = (await setupSession.req("GET", "/admin/session")).json().csrfToken;
    const codes: string[] = (await setupSession.req("POST", "/me/recovery-codes")).json().codes;
    void secret;

    // the phone and the passkey are gone: only the password and a code are left
    const cl = await pwSession("lost@rec.test");
    const page = await cl.req("GET", "/login/stepup");
    expect(page.body).toContain("data-recovery-form");
    // a second form in the same card, hidden until its row asks for it (the flow stays on this page)
    expect(page.body).toContain('data-view="recovery" hidden');
    expect(page.body).toContain('data-show-view="recovery"');
    expect(page.body).not.toContain("<details");
    // two cards and a link; the app code has its own view, which leads back to the choice
    expect(page.body).toContain('data-view="totp" hidden');
    expect(page.body.match(/class="card-row"/g)).toHaveLength(2);
    expect(page.body.match(/Usar outro método/g)).toHaveLength(3); // app, recovery code, passkey
    expect(errCode(await useCode(cl, "0000-0000-0000"))).toBe("recovery_failed");
    // typed carelessly: lower case, spaces, and the look-alike letters O / I / L for 0 / 1
    const typed = codes[3]!.toLowerCase().replaceAll("-", " ").replaceAll("0", "o").replaceAll("1", "l");
    const r = await useCode(cl, typed);
    ok(r);
    cl.csrf = r.json().csrfToken;
    expect((await cl.req("GET", "/admin/session")).json().mfa).toMatchObject({ satisfied: true, recoveryCodes: 9 });
    expect((await tokens(cl)).at).toMatchObject({ amr: ["pwd", "rec"], acr: "urn:aegis:acr:mfa" });
    expect(errCode(await useCode(await pwSession("lost@rec.test"), codes[3]!))).toBe("recovery_failed"); // single use

    // replace: register a new passkey at step-up (mode register although a passkey exists), drop the old app
    const after = (await cl.req("GET", "/login/stepup")).body;
    expect(after).toContain("data-label-input"); // a passkey to create
    expect(after).not.toContain("data-recovery-form");
    const o2 = await cl.req("POST", "/auth/stepup/options");
    expect(o2.json().mode).toBe("register");
    ok(await cl.req("POST", "/auth/stepup/verify", { json: { response: newAuthenticator().create(o2.json().options) } }));
    cl.csrf = (await cl.req("GET", "/admin/session")).json().csrfToken;
    ok(await cl.req("DELETE", "/me/totp"), 204);
    expect((await cl.req("GET", "/me/passkeys")).json()).toHaveLength(2);

    const actions = (await c.services.db.auditEvent.findMany({ where: { action: "recovery.used" } })).map((e) => e.metadata);
    expect(actions).toContainEqual(expect.objectContaining({ remaining: 9, ip: "127.0.0.1" }));
  });

  test("a code saved in the old hex format still works", async () => {
    const userId = await mkUser("hex@rec.test");
    await enrollTotp("hex@rec.test");
    const old = "3f9a-0c1e-b27d-84e0";
    const codeHash = createHash("sha256").update(old.replaceAll("-", "")).digest("hex");
    await c.services.db.recoveryCode.create({ data: { userId, codeHash } });
    ok(await useCode(await pwSession("hex@rec.test"), old.toUpperCase()));
  });
});

describe("staff email verification", () => {
  test("staff mark an address verified once; members cannot", async () => {
    const userId = await mkUser("vouch@rec.test");
    const cl = await pwSession("vouch@rec.test");
    expect(errCode(await cl.req("POST", `/admin/users/${userId}/verify-email`))).toBe("forbidden");
    ok(await owner.req("POST", `/admin/users/${userId}/verify-email`));
    const at = (await c.services.users.mustGet(userId)).emailVerifiedAt;
    expect(at).toBeTruthy();
    ok(await owner.req("POST", `/admin/users/${userId}/verify-email`)); // again: no change, no second event
    expect((await c.services.users.mustGet(userId)).emailVerifiedAt).toEqual(at);
    expect(await c.services.db.auditEvent.count({ where: { action: "user.email_verified", targetId: userId } })).toBe(1);
  });
});

describe("staff factor reset", () => {
  test("one factor at a time: only the chosen ones go, and the audit says which", async () => {
    const userId = await mkUser("partial@rec.test");
    const { cl } = await enrollTotp("partial@rec.test");
    await cl.req("POST", "/me/recovery-codes");
    ok(await owner.req("POST", `/admin/users/${userId}/reset-factors`, { json: { factors: ["recovery"] } }));
    expect(await c.services.recovery.remaining(userId)).toBe(0);
    expect(await c.services.totp.enabled(userId)).toBe(true);
    ok(await owner.req("POST", `/admin/users/${userId}/reset-factors`, { json: { factors: ["totp"] } }));
    expect(await c.services.totp.enabled(userId)).toBe(false);
    expect((await owner.req("POST", `/admin/users/${userId}/reset-factors`, { json: { factors: ["nope"] } })).statusCode).toBe(400);
    const ev = (await owner.req("GET", "/admin/audit?action=user.factors_reset")).json().items[0];
    expect(ev.metadata).toEqual({ factors: ["totp"] });
  });
  test("clears passkeys, app and codes, revokes sessions and refresh tokens; respects the policy", async () => {
    const userId = await mkUser("reset@rec.test");
    const { cl } = await enrollTotp("reset@rec.test");
    await cl.req("POST", "/me/recovery-codes");
    const t = await tokens(cl);
    const cookie = cl.jar.get("__Host-aegis_sid")!;

    expect(errCode(await cl.req("POST", `/admin/users/${userId}/reset-factors`))).toBe("forbidden"); // not staff
    const me = (await owner.req("GET", "/admin/session")).json().userId;
    expect((await owner.req("POST", `/admin/users/${me}/reset-factors`)).statusCode).toBe(409);

    ok(await owner.req("POST", `/admin/users/${userId}/reset-factors`));
    expect(await c.services.totp.enabled(userId)).toBe(false);
    expect(await c.services.passkeys.count(userId)).toBe(0);
    expect(await c.services.recovery.remaining(userId)).toBe(0);
    expect(await c.services.auth.resolve(cookie)).toBeNull();
    const rt = await newClient().req("POST", "/token", {
      form: { grant_type: "refresh_token", refresh_token: t.refresh_token, client_id: f.clientId! },
    });
    expect(rt.json().error).toBe("invalid_grant");
    const audit = await c.services.db.auditEvent.findFirst({ where: { action: "user.factors_reset", targetId: userId } });
    expect(audit).toBeTruthy();
    // the user signs in with the password again (no factor: not restricted)
    ok(await (await pwSession("reset@rec.test")).req("GET", "/admin/orgs"));

    // only an admin resets an admin
    const admin = await c.services.users.create({ email: "padmin@rec.test", name: "padmin" });
    await c.services.credentials.setPassword(admin.id, PW);
    await giveAegis(c, admin.id);
    const ac = await newClient().login("padmin@rec.test", PW);
    expect((await ac.req("POST", `/admin/users/${me}/reset-factors`)).statusCode).toBe(403);
    ok(await ac.req("POST", `/admin/users/${userId}/reset-factors`));
  });
});
