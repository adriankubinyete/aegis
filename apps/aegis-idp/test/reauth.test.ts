import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { decodeJwt } from "jose";
import { Client, type Ctx, pkce, setup } from "./helpers";

// prompt=login and max_age: the application asks the person to prove again who they are, and can check that they did.
let c: Ctx;
const CB = "http://localhost:4000/cb";
const PASS = "a-good-password-1";
const f = { clientId: "", user: "" };

beforeAll(async () => {
  c = await setup();
  const owner = await new Client(c.app).login("owner@example.com", "owner-password-123");
  const a = (await owner.req("POST", "/admin/apps", { json: { slug: "re", name: "Re", redirectUris: [CB] } })).json();
  f.clientId = a.clientId;
  const org = (await owner.req("POST", "/admin/orgs", { json: { slug: "reorg", name: "Re" } })).json().id;
  await owner.req("PUT", `/admin/orgs/${org}/apps/${a.id}`);
  for (const email of ["re@re.test", "other@re.test"]) {
    const u = await c.services.users.create({ email, name: email });
    await c.services.credentials.setPassword(u.id, PASS);
    const m = await c.services.orgs.addMember(org, u.id, "MEMBER");
    await owner.req("PUT", `/admin/orgs/${org}/members/${m.id}/apps/${a.id}`, { json: { roleIds: [] } });
    if (email.startsWith("re@")) f.user = u.id;
  }
});
afterAll(async () => {
  await c.app.close();
});

/** a browser already signed in, `age` seconds ago */
const browser = async (age = 0) => {
  const b = await new Client(c.app).login("re@re.test", PASS);
  await c.services.db.session.updateMany({ where: { userId: f.user }, data: { authTime: new Date(Date.now() - age * 1000) } });
  return b;
};
const url = (extra: Record<string, string>, challenge = pkce().challenge) =>
  `/authorize?${new URLSearchParams({ client_id: f.clientId, redirect_uri: CB, response_type: "code", scope: "openid", state: "s", code_challenge: challenge, code_challenge_method: "S256", ...extra })}`;
const open = async (b: Client, u: string) => {
  const r = await b.req("GET", u);
  return { status: r.statusCode, to: String(r.headers.location ?? ""), body: r.body };
};
const signIn = async (b: Client, loginUrl: string, email = "re@re.test") => {
  const returnTo = new URL(loginUrl, "http://x").searchParams.get("return_to")!;
  const page = await b.req("GET", loginUrl);
  const r = await b.req("POST", "/login", {
    form: { email, password: PASS, return_to: returnTo, _csrf: /name="_csrf" value="([^"]+)"/.exec(page.body)![1]! },
  });
  return { page: page.body, next: await open(b, String(r.headers.location)) };
};

describe("prompt=login", () => {
  test("asks again even with a session, then goes through once, with a fresh auth_time", async () => {
    const b = await browser(600);
    const { verifier, challenge } = pkce();
    const before = Math.floor(Date.now() / 1000);
    const r = await open(b, url({ prompt: "login" }, challenge));
    expect(r.to).toStartWith("/login?return_to=");
    const { page, next } = await signIn(b, r.to);
    expect(page).toContain("Confirme que é você");
    expect(page).toContain('value="re@re.test"');
    expect(next.to).toStartWith(`${CB}?code=`); // no loop
    const t = await b.req("POST", "/token", {
      form: {
        grant_type: "authorization_code",
        code: new URL(next.to).searchParams.get("code")!,
        redirect_uri: CB,
        code_verifier: verifier,
        client_id: f.clientId,
      },
    });
    expect(decodeJwt(t.json().id_token).auth_time as number).toBeGreaterThanOrEqual(before);
    // also in the access token: applications compare it with `before` of user.signed_out
    expect(decodeJwt(t.json().access_token).auth_time).toBe(decodeJwt(t.json().id_token).auth_time);
  });
  test("coming back without signing in again asks again", async () => {
    const b = await browser(0);
    const r = await open(b, url({ prompt: "login" }));
    const again = await open(b, new URL(r.to, "http://x").searchParams.get("return_to")!);
    expect(again.to).toStartWith("/login?return_to=");
  });
  test("works with no session, and for another person the application can tell", async () => {
    const b = new Client(c.app);
    expect((await signIn(b, (await open(b, url({ prompt: "login" }))).to)).next.to).toContain("code=");
    const d = await browser(0);
    expect((await signIn(d, (await open(d, url({ prompt: "login" }))).to, "other@re.test")).next.to).toContain("code=");
  });
  test("the same person keeps the session id, so signing out still reaches the other applications; the old cookie is dead", async () => {
    const b = await browser(0);
    const old = b.jar.get("__Host-aegis_sid");
    const was = await c.services.auth.resolve(old);
    await signIn(b, (await open(b, url({ prompt: "login" }))).to);
    expect(await c.services.auth.resolve(old)).toBeNull();
    expect((await c.services.auth.resolve(b.jar.get("__Host-aegis_sid")))!.sid).toBe(was!.sid);
  });
  test("another person gets another session, and the first one ends", async () => {
    const b = await browser(0);
    const was = (await c.services.auth.resolve(b.jar.get("__Host-aegis_sid")))!;
    await signIn(b, (await open(b, url({ prompt: "login" }))).to, "other@re.test");
    const now = (await c.services.auth.resolve(b.jar.get("__Host-aegis_sid")))!;
    expect(now.sid).not.toBe(was.sid);
    expect(now.userId).not.toBe(was.userId);
    expect((await c.services.db.session.findUnique({ where: { id: was.sid } }))!.revokedAt).not.toBeNull();
  });
  test("a password does not carry over the second factor of before", async () => {
    const b = await browser(0);
    const s = (await c.services.auth.resolve(b.jar.get("__Host-aegis_sid")))!;
    await c.services.db.session.update({ where: { id: s.sid }, data: { amr: ["pwd", "otp"] } });
    await signIn(b, (await open(b, url({ prompt: "login" }))).to);
    expect((await c.services.auth.resolve(b.jar.get("__Host-aegis_sid")))!.amr).toEqual(["pwd"]);
  });
});

describe("max_age", () => {
  test("a recent sign-in goes straight through; an older one is asked again, without a loop, zero included", async () => {
    expect((await open(await browser(30), url({ max_age: "60" }))).to).toContain("code=");
    for (const [age, max] of [
      [120, "60"],
      [0, "0"],
    ] as const) {
      const b = await browser(age);
      const r = await open(b, url({ max_age: max }));
      expect(r.to, max).toStartWith("/login?return_to=");
      expect((await signIn(b, r.to)).next.to, max).toContain("code=");
    }
  });
  test("with no session it asks once, not twice", async () => {
    const b = new Client(c.app);
    expect((await signIn(b, (await open(b, url({ max_age: "0" }))).to)).next.to).toContain("code=");
  });
  test("prompt=none answers login_required instead of showing a page", async () => {
    const r = await open(await browser(120), url({ max_age: "60", prompt: "none" }));
    expect(new URL(r.to).searchParams.get("error")).toBe("login_required");
    expect((await open(await browser(10), url({ max_age: "60", prompt: "none" }))).to).toContain("code=");
  });
  test("anything but a whole number is refused", async () => {
    for (const bad of ["-1", "1.5", "abc", "99999999999"])
      expect(new URL((await open(await browser(), url({ max_age: bad }))).to).searchParams.get("error"), bad).toBe("invalid_request");
  });
});

test("the ordinary sign-in page says nothing about confirming, and knows no email", async () => {
  const b = await browser();
  const p = (await b.req("GET", `/login?return_to=${encodeURIComponent(url({}))}`)).body;
  expect(p).toContain("<h1><small>Entre para continuar em</small>");
  expect(p).not.toContain("re@re.test");
});
