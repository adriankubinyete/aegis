import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { randomBytes } from "node:crypto";
import { loadEnv } from "../src/env";
import { Client, type Ctx, newAuthenticator, pkce, setup } from "./helpers";

// Three addresses on one server: each answers only its part, and the console's cookie is the same session as the sign-in.
const AUTH = "auth.test";
const API = "api.test";
const WEB = "console.test";
const ORIGIN = `https://${WEB}`;
let c: Ctx;
beforeAll(async () => {
  c = await setup({ CONSOLE_URL: ORIGIN, API_URL: `https://${API}` });
  for (const n of ["ana", "bia", "caio", "dora", "eva"]) {
    const u = await c.services.users.create({ email: `${n}@x.test`, name: n });
    await c.services.credentials.setPassword(u.id, "pw-12345");
  }
});
afterAll(async () => {
  await c.app.close();
});

/** one browser: a cookie jar per address, as __Host- cookies are */
function browser() {
  const jars: Record<string, Client> = { [AUTH]: new Client(c.app), [API]: new Client(c.app), [WEB]: new Client(c.app) };
  const at =
    (host: string) =>
    (method: string, url: string, o: Parameters<Client["req"]>[2] = {}) =>
      jars[host]!.req(method, url, { ...o, headers: { host, ...o.headers } });
  return { jars, auth: at(AUTH), api: at(API), web: at(WEB) };
}
type B = ReturnType<typeof browser>;
const signIn = async (b: B, email: string) => {
  const page = await b.auth("GET", "/login");
  const _csrf = /name="_csrf" value="([^"]+)"/.exec(page.body)![1]!;
  expect((await b.auth("POST", "/login", { form: { email, password: "pw-12345", _csrf } })).statusCode).toBe(303);
};
const enter = (challenge: string, to = "/orgs") => `/login/console?to=${encodeURIComponent(to)}&challenge=${challenge}`;
const codeIn = (location: unknown) => new URL(String(location)).hash.replace("#signin=", "");
const open = async (b: B) => {
  const p = pkce();
  const r = await b.auth("GET", enter(p.challenge));
  const x = await b.api("POST", "/admin/session/exchange", { json: { code: codeIn(r.headers.location), verifier: p.verifier } });
  expect(x.statusCode).toBe(200);
  const s = await b.api("GET", "/admin/session");
  b.jars[API]!.csrf = s.json().csrfToken;
  return s.json();
};

describe("each address answers its part", () => {
  let b: B;
  beforeAll(() => {
    b = browser();
  });
  test("the API has no sign-in page, no password, and nothing that sets the sign-in cookie", async () => {
    for (const [m, u] of [
      ["GET", "/login"],
      ["GET", "/authorize"],
      ["POST", "/token"],
      ["POST", "/admin/session"],
      ["POST", "/auth/stepup/totp"],
      ["POST", "/auth/stepup/recovery"],
      ["POST", "/auth/passkey/verify"],
      ["POST", "/me/passkeys"],
      ["POST", "/me/passkeys/options"],
      ["POST", "/me/totp/setup"],
      ["POST", "/me/google"],
      ["GET", "/console/"],
    ] as const)
      expect([u, (await b.api(m, u)).statusCode]).toEqual([u, 404]);
  });
  test("the sign-in address has no management API; /v1 still answers there and on the API", async () => {
    expect((await b.auth("GET", "/admin/session")).statusCode).toBe(404);
    expect((await b.auth("GET", "/admin/orgs")).statusCode).toBe(404);
    expect((await b.auth("GET", "/v1/orgs")).statusCode).toBe(401);
    expect((await b.api("GET", "/v1/orgs")).statusCode).toBe(401);
    expect((await b.auth("GET", "/.well-known/openid-configuration")).json().issuer).toBe("https://auth.test");
  });
  test("the probes answer anywhere, also by IP", async () => {
    for (const host of [AUTH, API, WEB, "127.0.0.1:3000"])
      expect((await new Client(c.app).req("GET", "/readyz", { headers: { host } })).statusCode).toBe(200);
  });
  test("the old console address goes to the new one, and never anywhere else", async () => {
    const to = async (u: string) => (await b.auth("GET", u)).headers.location;
    expect(await to("/console/orgs/1?x=1")).toBe(`${ORIGIN}/orgs/1?x=1`);
    expect(await to("/console")).toBe(`${ORIGIN}/`);
    expect(await to("/console//evil.test/x")).toBe(`${ORIGIN}/evil.test/x`);
    expect((await b.web("GET", "/console/users")).headers.location).toBe(`${ORIGIN}/users`);
  });
  test("only the console reads the API from a browser; pictures may be shown by it", async () => {
    const pre = (origin: string) =>
      b.api("OPTIONS", "/admin/orgs", {
        headers: { origin, "access-control-request-method": "POST", "access-control-request-headers": "content-type,x-csrf-token" },
      });
    const r = await pre(ORIGIN);
    expect(r.statusCode).toBe(204);
    expect(r.headers["access-control-allow-origin"]).toBe(ORIGIN);
    expect(r.headers["access-control-allow-credentials"]).toBe("true");
    expect((await pre("https://evil.test")).headers["access-control-allow-origin"]).toBeUndefined();
    expect((await b.auth("GET", "/login", { headers: { origin: ORIGIN } })).headers["access-control-allow-origin"]).toBeUndefined();
    expect((await b.api("GET", "/admin/session")).headers["cross-origin-resource-policy"]).toBe("same-site");
  });
});

describe("the console session", () => {
  test("not signed in: to the sign-in page, and back to ask again", async () => {
    const r = await browser().auth("GET", enter(pkce().challenge));
    expect(r.headers.location).toStartWith("/login?return_to=%2Flogin%2Fconsole");
  });
  test("a code opens it once, only with the secret of the tab that asked", async () => {
    const b = browser();
    await signIn(b, "ana@x.test");
    const p = pkce();
    const r = await b.auth("GET", enter(p.challenge, "/orgs/1?tab=a"));
    expect(r.headers.location).toStartWith(`${ORIGIN}/orgs/1?tab=a#signin=`);
    const x = (code: string, verifier: string) => b.api("POST", "/admin/session/exchange", { json: { code, verifier } });
    const code = codeIn(r.headers.location);
    expect((await x(code, pkce().verifier)).statusCode).toBe(401);
    expect((await x(code, p.verifier)).statusCode).toBe(401); // a wrong try spends it
    const again = codeIn((await b.auth("GET", enter(p.challenge))).headers.location);
    const ok = await x(again, p.verifier);
    expect(ok.json()).toEqual({ signedInWith: "password" });
    expect(ok.cookies.map((k: { name: string }) => k.name)).toEqual(["__Host-aegis_console"]);
    expect((await x(again, p.verifier)).statusCode).toBe(401);
    expect((await b.api("GET", "/admin/session")).json().email).toBe("ana@x.test");
  });
  test("a late code, a form post, and a code used as a cookie do not work", async () => {
    const b = browser();
    await signIn(b, "ana@x.test");
    const p = pkce();
    const code = codeIn((await b.auth("GET", enter(p.challenge))).headers.location);
    expect((await b.api("GET", "/admin/session", { headers: { cookie: `__Host-aegis_console=${code}` } })).statusCode).toBe(401);
    expect((await b.api("POST", "/admin/session/exchange", { form: { code, verifier: p.verifier } })).statusCode).toBe(415);
    await c.services.db.consoleSession.updateMany({ where: { challenge: p.challenge }, data: { expiresAt: new Date(0) } });
    expect((await b.api("POST", "/admin/session/exchange", { json: { code, verifier: p.verifier } })).statusCode).toBe(401);
  });
  test("the two cookies are not interchangeable", async () => {
    const b = browser();
    await signIn(b, "ana@x.test");
    await open(b);
    const sid = b.jars[AUTH]!.jar.get("__Host-aegis_sid")!;
    const con = b.jars[API]!.jar.get("__Host-aegis_console")!;
    const api = (cookie: string) => new Client(c.app).req("GET", "/admin/session", { headers: { host: API, cookie } });
    expect((await api(`__Host-aegis_sid=${sid}`)).statusCode).toBe(401);
    expect((await api(`__Host-aegis_sid=${con}`)).statusCode).toBe(401);
    const me = await new Client(c.app).req("GET", "/me/passkeys", { headers: { host: AUTH, cookie: `__Host-aegis_sid=${con}` } });
    expect(me.statusCode).toBe(401);
  });
  test("signing out of the console ends the sign-in, and the other way round", async () => {
    for (const from of ["api", "auth"] as const) {
      const b = browser();
      await signIn(b, "bia@x.test");
      await open(b);
      if (from === "api") expect((await b.api("DELETE", "/admin/session")).statusCode).toBe(204);
      else await b.auth("GET", "/logout");
      expect((await b.api("GET", "/admin/session")).statusCode).toBe(401);
      expect((await b.auth("GET", enter(pkce().challenge))).headers.location).toStartWith("/login?");
    }
  });
  test("suspending the person ends it at once", async () => {
    const b = browser();
    await signIn(b, "caio@x.test");
    const { userId } = await open(b);
    await c.services.users.setStatus(userId, "SUSPENDED");
    expect((await b.api("GET", "/admin/session")).statusCode).toBe(401);
  });
  test("a second factor added on the sign-in address raises the open console session", async () => {
    const b = browser();
    await signIn(b, "dora@x.test");
    expect((await open(b)).mfa.satisfied).toBe(false);
    const page = await b.auth("GET", "/login/add/passkey");
    expect(page.statusCode).toBe(200);
    expect(page.body).toContain("recovery-codes"); // the first factor: then the codes
    b.jars[AUTH]!.csrf = /data-csrf="([^"]+)"/.exec(page.body)![1]!;
    const key = newAuthenticator();
    const o = await b.auth("POST", "/me/passkeys/options");
    expect((await b.auth("POST", "/me/passkeys", { json: { response: key.create(o.json()), label: "k" } })).statusCode).toBe(201);
    expect((await b.api("GET", "/admin/session")).json().mfa).toMatchObject({ satisfied: true, passkeys: 1 });
    expect((await b.auth("GET", enter(pkce().challenge))).headers.location).toStartWith(ORIGIN); // and the sign-in cookie is alive
  });
  test("a password alone does not open it for someone with a second factor", async () => {
    const b = browser();
    await signIn(b, "dora@x.test");
    expect((await b.auth("GET", enter(pkce().challenge))).headers.location).toStartWith("/login/stepup?return_to=%2Flogin%2Fconsole");
    expect((await b.auth("GET", "/login/add/totp")).headers.location).toStartWith("/login/stepup?");
  });
});

test("one sign-in serves the second application without asking anything", async () => {
  const { db, orgs, apps } = c.services;
  const eva = await db.user.findUniqueOrThrow({ where: { email: "eva@x.test" } });
  const org = await db.organization.create({ data: { slug: "sso", name: "SSO" } });
  const member = await orgs.addMember(org.id, eva.id, "MEMBER");
  const b = browser();
  const go = async (slug: string) => {
    const a = await db.application.findUniqueOrThrow({ where: { slug } });
    const q = new URLSearchParams({
      client_id: a.clientId,
      redirect_uri: `https://${slug}.test/cb`,
      response_type: "code",
      scope: "openid",
      state: "s",
      nonce: "n",
      code_challenge: pkce().challenge,
      code_challenge_method: "S256",
    });
    return String((await b.auth("GET", `/authorize?${q}`)).headers.location);
  };
  for (const slug of ["site-a", "site-b"]) {
    await apps.create({
      slug,
      name: slug,
      confidential: false,
      redirectUris: [`https://${slug}.test/cb`],
      postLogoutRedirectUris: [],
    } as never);
    const a = await db.application.findUniqueOrThrow({ where: { slug } });
    await db.orgApplication.create({ data: { orgId: org.id, applicationId: a.id } });
    await db.appAccess.create({ data: { orgId: org.id, orgMemberId: member.id, applicationId: a.id } });
  }
  expect(await go("site-a")).toStartWith("/login?");
  await signIn(b, "eva@x.test");
  expect(await go("site-a")).toStartWith("https://site-a.test/cb?code=");
  expect(await go("site-b")).toStartWith("https://site-b.test/cb?code="); // straight back, no page
});

test("the settings go together and name three addresses", () => {
  const env = (o: Record<string, string>) =>
    loadEnv({ DATABASE_URL: "postgresql://x", ISSUER: "https://auth.test", KEY_ENCRYPTION_KEY: randomBytes(32).toString("base64"), ...o });
  expect(() => env({ CONSOLE_URL: ORIGIN })).toThrow("go together");
  expect(() => env({ CONSOLE_URL: ORIGIN, API_URL: ORIGIN })).toThrow("three different");
  expect(() => env({ CONSOLE_URL: `${ORIGIN}/painel`, API_URL: "https://api.test" })).toThrow("CONSOLE_URL");
  expect(env({ CONSOLE_URL: "", API_URL: "" }).CONSOLE_URL).toBeUndefined();
});
