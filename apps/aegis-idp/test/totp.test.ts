import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { createLocalJWKSet, jwtVerify } from "jose";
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
/** code for the step `offset` periods from now (the server accepts -1, 0 and +1) */
const codeOf = (secret: string, offset = 0) =>
  new TOTP({ secret: Secret.fromBase32(secret) }).generate({ timestamp: Date.now() + offset * 30_000 });

async function mkUser(email: string, orgId = f.org!) {
  const u = await c.services.users.create({ email, name: email.split("@")[0]! });
  await c.services.credentials.setPassword(u.id, PW);
  const m = await c.services.orgs.addMember(orgId, u.id, "MEMBER");
  ok(await owner.req("PUT", `/admin/orgs/${orgId}/members/${m.id}/apps/${f.appId}`, { json: { roleIds: [f.role] } }));
  return u.id;
}
/** password-only browser session with its CSRF token */
async function pwSession(email: string) {
  const cl = newClient();
  await cl.pageCsrf();
  const r = await cl.req("POST", "/login", { form: { email, password: PW, _csrf: cl.csrf } });
  expect(r.statusCode, r.body).toBe(303);
  cl.csrf = (await cl.req("GET", "/admin/session")).json().csrfToken;
  return cl;
}
const stepUpTotp = (cl: Client, code: string, returnTo?: string) =>
  cl.req("POST", "/auth/stepup/totp", { json: { code, ...(returnTo ? { return_to: returnTo } : {}) } });
/** enrolls an authenticator app on a password session with the previous step's code (steps 0 and +1 stay usable); returns the secret */
async function enroll(cl: Client) {
  const s = await cl.req("POST", "/me/totp/setup");
  ok(s);
  const r = await stepUpTotp(cl, codeOf(s.json().secret, -1));
  ok(r);
  cl.csrf = r.json().csrfToken;
  return s.json().secret as string;
}
async function authorize(cl: Client, extra: Record<string, string> = {}) {
  const { challenge, verifier } = pkce();
  const q = new URLSearchParams({
    client_id: extra.client_id ?? f.clientId!,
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

beforeAll(async () => {
  c = await setup();
  owner = await newClient().login(...OWNER);
  const app = await owner.req("POST", "/admin/apps", { json: { slug: "otpapp", name: "OTP App", redirectUris: [CB] } });
  ok(app, 201);
  f.appId = app.json().id;
  f.clientId = app.json().clientId;
  const role = await owner.req("POST", `/admin/apps/${f.appId}/roles`, { json: { name: "user", delegable: true } });
  ok(role, 201);
  f.role = role.json().id;
  const org = await owner.req("POST", "/admin/orgs", { json: { slug: "otporg", name: "OTP Org" } });
  ok(org, 201);
  f.org = org.json().id;
  ok(await owner.req("PUT", `/admin/orgs/${f.org}/apps/${f.appId}`));
});
afterAll(async () => {
  await c.app.close();
});

describe("authenticator app (TOTP)", () => {
  test("enrollment: QR code, first code confirms in the same session, session goes to level mfa", async () => {
    await mkUser("enroll@otp.test");
    const cl = await pwSession("enroll@otp.test");
    const s = await cl.req("POST", "/me/totp/setup");
    ok(s);
    const { secret, uri, qrSvg } = s.json();
    expect(decodeURIComponent(uri)).toStartWith("otpauth://totp/Aegis Identity Provider:enroll@otp.test?");
    expect(new URL(uri).searchParams.get("issuer")).toBe("Aegis Identity Provider");
    expect((await cl.req("POST", "/auth/stepup/options")).json().options.rp.name).toBe("Aegis Identity Provider"); // the same name
    expect(uri).toContain(`secret=${secret}`);
    expect(qrSvg).toStartWith("<svg");
    // the secret is stored encrypted
    const row = (await c.services.db.totpCredential.findFirst({ where: { secretEnc: { not: "" } }, orderBy: { createdAt: "desc" } }))!;
    expect(row.secretEnc).not.toContain(secret);
    expect(row.confirmedAt).toBeNull();

    // pending is bound to the session that started it
    const other = await pwSession("enroll@otp.test");
    expect(errCode(await stepUpTotp(other, codeOf(secret)))).toBe("totp_failed");
    expect(errCode(await stepUpTotp(cl, "000000"))).toBe("totp_failed");
    expect((await stepUpTotp(cl, "12345")).statusCode).toBe(400); // not 6 digits

    const r = await stepUpTotp(cl, codeOf(secret).replace(/(\d{3})/, "$1 "), "/console/"); // spaces are ignored
    ok(r);
    expect(r.json().redirect).toBe("/login/recovery-codes?return_to=%2Fconsole%2F"); // first factor: show recovery codes
    cl.csrf = r.json().csrfToken;
    expect((await cl.req("GET", "/admin/session")).json().mfa).toEqual({
      required: true,
      satisfied: true,
      passkeys: 0,
      totp: true,
      recoveryCodes: 0,
    });
    const t = await tokens(cl);
    expect(t.at).toMatchObject({ amr: ["pwd", "otp"], acr: "urn:aegis:acr:mfa" });
    expect(errCode(await cl.req("POST", "/me/totp/setup"))).toBe("conflict"); // one per user
  });

  test("a password session of a TOTP user is restricted until a code is given; codes are single use", async () => {
    await mkUser("daily@otp.test");
    const secret = await enroll(await pwSession("daily@otp.test"));
    const cl = await pwSession("daily@otp.test");
    expect(errCode(await cl.req("GET", "/admin/orgs"))).toBe("mfa_required");
    const page = await cl.req("GET", "/login/stepup?return_to=%2F");
    expect(page.body).toContain("data-totp-form");
    expect(page.body).not.toContain("data-totp-setup");
    expect(page.body).not.toContain("data-passkey="); // no passkey yet, and a password session may not add one

    // OIDC: the password session must step up before a code is issued
    const a = await authorize(cl);
    expect(a.url!.pathname).toBe("/login/stepup");
    expect(a.url!.searchParams.get("level")).toBe("mfa");

    // codes computed up front: the assertions do not depend on crossing a 30 s boundary
    const [older, now, next] = [codeOf(secret, -1), codeOf(secret, 0), codeOf(secret, 1)];
    ok(await stepUpTotp(cl, now));
    ok(await cl.req("GET", "/admin/orgs"));
    const again = await pwSession("daily@otp.test");
    expect(errCode(await stepUpTotp(again, now))).toBe("totp_failed"); // replay, even from another session
    expect(errCode(await stepUpTotp(again, older))).toBe("totp_failed"); // a step at or before the last accepted one
    ok(await stepUpTotp(again, next));
    const t = await tokens(again);
    expect(t.at.acr).toBe("urn:aegis:acr:mfa");
  });

  test("a password session cannot plant a passkey on a TOTP account (enrollment needs the strongest factor)", async () => {
    await mkUser("hole@otp.test");
    const secret = await enroll(await pwSession("hole@otp.test"));
    const cl = await pwSession("hole@otp.test");
    expect(errCode(await cl.req("POST", "/auth/stepup/options"))).toBe("mfa_required");
    // even with a valid registration challenge for this session, verify refuses to store the passkey
    const a = newAuthenticator();
    const sess = (await c.services.auth.resolve(cl.jar.get("__Host-aegis_sid")))!;
    const opts = await c.services.passkeys.registrationOptions(await c.services.users.mustGet(sess.userId), sess.sid);
    expect(errCode(await cl.req("POST", "/auth/stepup/verify", { json: { response: a.create(opts) } }))).toBe("mfa_required");
    expect(await c.services.passkeys.count(sess.userId)).toBe(0);
    expect(errCode(await cl.req("POST", "/me/passkeys/options"))).toBe("mfa_required");
    expect(errCode(await cl.req("DELETE", "/me/totp"))).toBe("mfa_required");
    // after the code, the session may add a passkey (and then holds phr)
    const r = await stepUpTotp(cl, codeOf(secret, 0));
    ok(r);
    cl.csrf = r.json().csrfToken;
    const o = await cl.req("POST", "/auth/stepup/options");
    ok(o);
    expect(o.json().mode).toBe("register");
    await cl.stepUp(a);
    expect((await tokens(cl)).at).toMatchObject({ amr: ["pwd", "otp", "hwk", "user"], acr: "urn:aegis:acr:phr" });
    // with a passkey, managing factors needs the passkey: an otp session is not enough any more
    const otpOnly = await pwSession("hole@otp.test");
    ok(await stepUpTotp(otpOnly, codeOf(secret, 1)));
    otpOnly.csrf = (await otpOnly.req("GET", "/admin/session")).json().csrfToken;
    ok(await otpOnly.req("GET", "/admin/orgs")); // level mfa is enough for the account itself
    expect(errCode(await otpOnly.req("DELETE", "/me/totp"))).toBe("mfa_required");
    expect(errCode(await otpOnly.req("POST", "/me/passkeys/options"))).toBe("mfa_required");
  });

  test("5 wrong codes in a row lock the authenticator for 15 minutes", async () => {
    const userId = await mkUser("lock@otp.test");
    const secret = await enroll(await pwSession("lock@otp.test"));
    const cl = await pwSession("lock@otp.test");
    for (let i = 0; i < 4; i++) expect(errCode(await stepUpTotp(cl, "000000"))).toBe("totp_failed");
    ok(await stepUpTotp(cl, codeOf(secret, 0))); // success resets the counter
    const cl2 = await pwSession("lock@otp.test");
    for (let i = 0; i < 5; i++) expect(errCode(await stepUpTotp(cl2, "000000"))).toBe("totp_failed");
    const locked = await stepUpTotp(cl2, codeOf(secret, 1));
    expect(locked.statusCode).toBe(429);
    expect(errCode(locked)).toBe("totp_locked");
    const row = (await c.services.db.totpCredential.findUnique({ where: { userId } }))!;
    expect(row.lockedUntil!.getTime()).toBeGreaterThan(Date.now() + 14 * 60_000);
  });

  test("level mfa satisfies requireMfa (app); acr_values=phr still asks for a passkey", async () => {
    const strict = await owner.req("POST", "/admin/apps", {
      json: { slug: "otpstrict", name: "Strict", redirectUris: [CB], requireMfa: true },
    });
    ok(strict, 201);
    ok(await owner.req("PUT", `/admin/orgs/${f.org}/apps/${strict.json().id}`));
    const role = await owner.req("POST", `/admin/apps/${strict.json().id}/roles`, { json: { name: "u", delegable: true } });
    const userId = await mkUser("pol@otp.test");
    const m = (await c.services.orgs.getMember(f.org!, userId))!;
    ok(await owner.req("PUT", `/admin/orgs/${f.org}/members/${m.id}/apps/${strict.json().id}`, { json: { roleIds: [role.json().id] } }));
    const secret = await enroll(await pwSession("pol@otp.test"));
    const cl = await pwSession("pol@otp.test");
    ok(await stepUpTotp(cl, codeOf(secret, 0)));
    const code = (await authorize(cl, { client_id: strict.json().clientId })).url!.searchParams.get("code");
    expect(code).toBeTruthy();

    const phr = await authorize(cl, { acr_values: "urn:aegis:acr:phr" });
    expect(phr.url!.pathname).toBe("/login/stepup");
    expect(phr.url!.searchParams.get("level")).toBe("phr");
    const page = await cl.req("GET", phr.url!.pathname + phr.url!.search);
    expect(page.body).toContain("data-label-input"); // the otp session may add one (a passkey to create)
    expect(page.body).not.toContain("data-totp");
    const silent = await authorize(cl, { acr_values: "urn:aegis:acr:phr", prompt: "none" });
    expect(silent.url!.searchParams.get("error")).toBe("interaction_required");

    // someone with access to Aegis and only an authenticator app
    const staff = await c.services.users.create({ email: "staff@otp.test", name: "staff" });
    await c.services.credentials.setPassword(staff.id, PW);
    await giveAegis(c, staff.id);
    const sc = await pwSession("staff@otp.test");
    ok(await sc.req("GET", "/admin/users")); // no factor yet, and nothing demands one
    const page2 = await sc.req("GET", "/login/stepup");
    expect(page2.body).toContain("data-totp-setup"); // may enroll either factor
    await enroll(sc);
    ok(await sc.req("GET", "/admin/users"));
    // from now on the password alone is not enough, until the factor is removed
    expect(errCode(await (await pwSession("staff@otp.test")).req("GET", "/admin/users"))).toBe("mfa_required");
    ok(await sc.req("DELETE", "/me/totp"), 204);
    ok(await (await pwSession("staff@otp.test")).req("GET", "/admin/users"));
  });

  test("enrolling a factor stops password refresh tokens; removing it frees the password session again", async () => {
    await mkUser("rt@otp.test");
    const cl = await pwSession("rt@otp.test");
    const t = await tokens(cl);
    const secret = await enroll(cl);
    const r = await newClient().req("POST", "/token", {
      form: { grant_type: "refresh_token", refresh_token: t.refresh_token, client_id: f.clientId! },
    });
    expect(r.json().error).toBe("invalid_grant");

    const d = await cl.req("DELETE", "/me/totp");
    ok(d, 204);
    expect((await cl.req("GET", "/admin/session")).json().mfa).toMatchObject({ required: false, totp: false });
    const pw = await pwSession("rt@otp.test");
    ok(await pw.req("GET", "/admin/orgs"));
    expect(errCode(await pw.req("DELETE", "/me/totp"))).toBe("not_found");
    void secret;
  });

  test("discovery, metrics and audit", async () => {
    const d = (await newClient().req("GET", "/.well-known/openid-configuration")).json();
    expect(d.acr_values_supported).toEqual(["urn:aegis:acr:password", "urn:aegis:acr:mfa", "urn:aegis:acr:phr"]);
    const m = await newClient().req("GET", "/metrics", { headers: { authorization: `Bearer ${c.env.METRICS_TOKEN}` } });
    expect(m.body).toMatch(/aegis_totp_checks_total\{kind="confirm",result="success"\} [1-9]/);
    expect(m.body).toMatch(/aegis_totp_checks_total\{kind="verify",result="replay"\} [1-9]/);
    expect(m.body).toMatch(/aegis_totp_checks_total\{kind="verify",result="locked"\} [1-9]/);
    const actions = (await c.services.db.auditEvent.findMany({ select: { action: true } })).map((e) => e.action);
    for (const a of ["totp.enroll", "totp.delete", "auth.stepup"]) expect(actions).toContain(a);
    const js = await newClient().req("GET", "/static/stepup.js");
    ok(js);
    expect(String(js.headers["content-type"])).toContain("javascript");
  });
});
