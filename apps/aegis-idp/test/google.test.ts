import { afterAll, beforeAll, beforeEach, describe, expect, test } from "bun:test";
import { createHash } from "node:crypto";
import { exportJWK, generateKeyPair, SignJWT } from "jose";
import { fakeMailer } from "../src/common/mailer";
import { googleClient } from "../src/federation/google";
import { Client, type Ctx, setup } from "./helpers";

// Sign-in with Google against a fake Google that signs real tokens. The accounts already exist: Google never makes one,
// and an equal email address alone never opens one.
let c: Ctx, owner: Client;
const mail = fakeMailer();
const keys = await generateKeyPair("RS256");
const other = await generateKeyPair("RS256");
const jwk = { ...(await exportJWK(keys.publicKey)), kid: "g", alg: "RS256" };
type Person = { sub: string; email: string; email_verified?: boolean; hd?: string };
let person: Person;
/** what the fake Google does wrong, per test */
let twist: { nonce?: string; aud?: string; iss?: string; foreignKey?: boolean; status?: number } = {};
const codes = new Map<string, { nonce: string; challenge: string; person: Person }>();
const google = Bun.serve({
  port: 0,
  async fetch(req): Promise<Response> {
    if (new URL(req.url).pathname === "/certs") return Response.json({ keys: [jwk] });
    const f = new URLSearchParams(await req.text());
    const g = codes.get(f.get("code") ?? "");
    codes.delete(f.get("code") ?? "");
    const right = g && createHash("sha256").update(f.get("code_verifier")!).digest("base64url") === g.challenge;
    if (twist.status || !right || f.get("client_secret") !== "secret")
      return Response.json({ error: "invalid_grant" }, { status: twist.status ?? 400 });
    const token = await new SignJWT({ email_verified: true, ...g.person, nonce: twist.nonce ?? g.nonce })
      .setProtectedHeader({ alg: "RS256", kid: "g" })
      .setIssuer(twist.iss ?? base)
      .setAudience(twist.aud ?? "client")
      .setExpirationTime("5m")
      .sign(twist.foreignKey ? other.privateKey : keys.privateKey);
    return Response.json({ id_token: token });
  },
});
const base = `http://localhost:${google.port}`;
const COOKIE = "__Host-aegis_google";
const PASS = "a-good-password-1";
const f = { app: "", clientId: "" };
const ok = (r: { statusCode: number; body: string }, code = 200) => expect(r.statusCode, r.body).toBe(code);

beforeAll(async () => {
  c = await setup({}, undefined, {
    mailer: mail.mailer,
    google: googleClient({
      clientId: "client",
      clientSecret: "secret",
      redirectUri: "https://auth.test/login/google/callback",
      endpoints: { authorize: `${base}/auth`, token: `${base}/token`, jwks: `${base}/certs`, issuer: base },
    }),
  });
  owner = await (await new Client(c.app).login("owner@example.com", "owner-password-123")).enroll("owner@example.com");
  const a = (await owner.req("POST", "/admin/apps", { json: { slug: "goo", name: "Goo", redirectUris: ["http://x.test/cb"] } })).json();
  Object.assign(f, { app: a.id, clientId: a.clientId });
});
beforeEach(() => {
  twist = {};
});
afterAll(async () => {
  await c.app.close();
  google.stop(true);
});

const user = async (email: string, o: { password?: boolean; verified?: boolean } = {}) => {
  const u = await c.services.users.create({ email, name: "P" });
  if (o.password) await c.services.credentials.setPassword(u.id, PASS);
  if (o.verified) await c.services.users.markEmailVerified(u.id);
  return u.id;
};
/** the person picks `person` at Google: the address Google sends the browser back to */
const atGoogle = (loc: string) => {
  const q = new URL(loc).searchParams;
  const code = crypto.randomUUID();
  codes.set(code, { nonce: q.get("nonce")!, challenge: q.get("code_challenge")!, person });
  return `/login/google/callback?state=${q.get("state")}&code=${code}&scope=x&authuser=0`;
};
const go = async (b: Client, url: string) => {
  const r = await b.req("GET", url);
  return String(r.headers.location ?? "");
};
const start = (b: Client, returnTo = "/console/") => go(b, `/login/google?return_to=${encodeURIComponent(returnTo)}`);
const signIn = async (who: Person, b = new Client(c.app)) => {
  person = who;
  return { b, to: await go(b, atGoogle(await start(b))) };
};
const me = async (b: Client) => (await c.services.auth.resolve(b.jar.get("__Host-aegis_sid")))?.userId ?? null;
const actions = async (id: string) =>
  (await c.services.db.auditEvent.findMany({ where: { actorId: id }, orderBy: { at: "asc" } })).map((e) => e.action);

describe("signing in", () => {
  test("what Aegis asks Google for", async () => {
    const q = new URL(await start(new Client(c.app))).searchParams;
    expect(Object.fromEntries(q)).toMatchObject({
      client_id: "client",
      redirect_uri: "https://auth.test/login/google/callback",
      response_type: "code",
      scope: "openid email",
      code_challenge_method: "S256",
      prompt: "select_account",
    });
  });
  test("a verified account is connected on the first sign-in, and found by the Google id after that", async () => {
    const id = await user("ana@gmail.com", { password: true, verified: true });
    const r = await signIn({ sub: "g-ana", email: "Ana@gmail.com" });
    expect(r.to).toBe("/console/");
    expect(await me(r.b)).toBe(id);
    expect((await c.services.auth.resolve(r.b.jar.get("__Host-aegis_sid")))!.amr).toEqual(["fed"]);
    expect(r.b.jar.get(COOKIE)).toBeFalsy();
    // the address at Google changed: still the same person
    expect(await me((await signIn({ sub: "g-ana", email: "ana.nova@gmail.com" })).b)).toBe(id);
    expect(await actions(id)).toEqual(["user.google_link", "auth.login", "auth.login"]);
  });
  test("a new browser sends the email about it, the same browser does not", async () => {
    await user("novo@gmail.com", { password: true, verified: true });
    const alerts = async () => {
      await Bun.sleep(150); // it goes out after the answer
      return mail.alerts.filter((m) => m.to === "novo@gmail.com").length;
    };
    const { b } = await signIn({ sub: "g-novo", email: "novo@gmail.com" });
    expect(await alerts()).toBe(1);
    await signIn({ sub: "g-novo", email: "novo@gmail.com" }, b);
    expect(await alerts()).toBe(1);
    await signIn({ sub: "g-novo", email: "novo@gmail.com" });
    expect(await alerts()).toBe(2);
  });
  test("nobody with that address, or suspended: no account is made, and the page says why", async () => {
    const before = await c.services.db.user.count();
    const r = await signIn({ sub: "g-x", email: "nobody@gmail.com" });
    expect(r.to).toBe("/login?return_to=%2Fconsole%2F&google=unknown");
    expect((await r.b.req("GET", r.to)).body).toContain("Não há uma conta ativa com esse e-mail do Google");
    expect(await c.services.db.user.count()).toBe(before);
    const id = await user("out@gmail.com", { password: true, verified: true });
    await signIn({ sub: "g-out", email: "out@gmail.com" });
    await c.services.users.setStatus(id, "SUSPENDED");
    const s = await signIn({ sub: "g-out", email: "out@gmail.com" });
    expect(s.to).toContain("google=unknown");
    expect(await me(s.b)).toBeNull();
  });
  test("whoever has a second factor is still asked for it", async () => {
    await c.services.db.user.update({ where: { email: "owner@example.com" }, data: { emailVerifiedAt: new Date() } });
    const r = await signIn({ sub: "g-owner", email: "owner@example.com", hd: "example.com" });
    expect(r.to).toStartWith("/login/stepup?return_to=");
    expect((await r.b.req("GET", "/admin/apps")).json().error.code).toBe("mfa_required");
    await c.services.federation.unlink((await me(r.b))!);
  });
});

describe("an equal address is not enough", () => {
  const confirm = async (email: string, who: Person) => {
    const id = await user(email, { password: true });
    const r = await signIn(who);
    expect(r.to).toEndWith("&google=confirm");
    expect(await me(r.b)).toBeNull();
    expect(await c.services.federation.of(id)).toBeNull();
    return { id, ...r };
  };
  const type = async (b: Client, page: string, email: string, password = PASS) =>
    b.req("POST", "/login", {
      form: { email, password, return_to: "/console/", google: "confirm", _csrf: /name="_csrf" value="([^"]+)"/.exec(page)![1]! },
    });

  test("a password nobody proved to be the owner's: it is asked once, then Google is enough", async () => {
    const who = { sub: "g-unv", email: "unv@gmail.com" };
    const { id, b, to } = await confirm("unv@gmail.com", who);
    const page = (await b.req("GET", to)).body;
    expect(page).toContain("Conectar o Google");
    expect(page).toContain('value="unv@gmail.com"');
    ok(await type(b, page, "unv@gmail.com", "not-the-password"), 401);
    expect(await c.services.federation.of(id)).toBeNull();
    ok(await type(b, page, "unv@gmail.com"), 303);
    expect((await c.services.federation.of(id))!.email).toBe("unv@gmail.com");
    expect((await c.services.users.byId(id))!.emailVerifiedAt).not.toBeNull();
    expect(await me((await signIn(who)).b)).toBe(id);
  });
  test("an address Google does not answer for (not Gmail, no Workspace) asks for the password even when Aegis verified it", async () => {
    const id = await user("eva@outlook.com", { password: true, verified: true });
    expect((await signIn({ sub: "g-eva", email: "eva@outlook.com" })).to).toEndWith("&google=confirm");
    expect(await c.services.federation.of(id)).toBeNull();
    const w = await user("wes@corp.com", { password: true, verified: true });
    expect(await me((await signIn({ sub: "g-wes", email: "wes@corp.com", hd: "corp.com" })).b)).toBe(w);
    await user("fake@corp2.com", { password: true, verified: true });
    const no = await signIn({ sub: "g-fake", email: "fake@corp2.com", hd: "corp2.com", email_verified: false });
    expect(no.to).toEndWith("&google=confirm");
  });
  test("the password of someone else connects nothing", async () => {
    const { id, b, to } = await confirm("vic@gmail.com", { sub: "g-vic", email: "vic@gmail.com" });
    const page = (await b.req("GET", to)).body;
    const x = await user("mallory@x.test", { password: true });
    ok(await type(b, page, "mallory@x.test"), 303);
    expect(await c.services.federation.of(id)).toBeNull();
    expect(await c.services.federation.of(x)).toBeNull();
  });
  test("the address changed hands: another Google account with it does not get in", async () => {
    await user("hand@corp.com", { password: true, verified: true });
    await signIn({ sub: "g-old", email: "hand@corp.com", hd: "corp.com" });
    const r = await signIn({ sub: "g-new", email: "hand@corp.com", hd: "corp.com" });
    expect(r.to).toContain("google=taken");
    expect(await me(r.b)).toBeNull();
  });
});

describe("an account waiting for activation", () => {
  test("Google activates it, and the link someone may still hold stops working", async () => {
    const id = await user("new@gmail.com");
    const link = await c.services.credentials.createLink(id);
    expect(await c.services.credentials.activated(id)).toBe(false);
    expect(await me((await signIn({ sub: "g-new1", email: "new@gmail.com" })).b)).toBe(id);
    expect(await c.services.credentials.activated(id)).toBe(true);
    expect((await c.services.users.byId(id))!.emailVerifiedAt).not.toBeNull();
    ok(await new Client(c.app).req("POST", "/password/preview", { json: { token: link.token } }), 410);
    const listed = await owner.req("GET", "/admin/users?q=new@gmail.com&status=PENDING");
    expect(listed.json().items).toEqual([]);
    expect((await owner.req("GET", `/admin/users/${id}/overview`)).json()).toMatchObject({
      user: { activated: true },
      factors: { google: "new@gmail.com" },
    });
  });
  test("not for an address Google does not answer for", async () => {
    const id = await user("new@outlook.com");
    expect((await signIn({ sub: "g-new2", email: "new@outlook.com" })).to).toContain("google=unknown");
    expect(await c.services.credentials.activated(id)).toBe(false);
  });
});

describe("the answer is only good once, in the browser that asked", () => {
  test("another browser, a second use, no cookie, an old one", async () => {
    await user("once@gmail.com", { password: true, verified: true });
    person = { sub: "g-once", email: "once@gmail.com" };
    const a = new Client(c.app);
    const url = atGoogle(await start(a));
    const b = new Client(c.app);
    expect(await go(b, url)).toContain("google=failed");
    await start(b);
    expect(await go(b, url)).toContain("google=failed");
    expect(await me(b)).toBeNull();
    expect(await go(a, url)).toBe("/console/");
    expect(await go(a, url)).toContain("google=failed");
    const d = new Client(c.app);
    const old = atGoogle(await start(d));
    await c.services.db.federationFlow.updateMany({ data: { expiresAt: new Date(0) } });
    expect(await go(d, old)).toContain("google=failed");
  });
  test("a token that is not for us is refused", async () => {
    await user("tok@gmail.com", { password: true, verified: true });
    for (const t of [{ nonce: "x" }, { aud: "another-app" }, { iss: "https://evil.test" }, { foreignKey: true }, { status: 500 }]) {
      twist = t;
      const r = await signIn({ sub: "g-tok", email: "tok@gmail.com" });
      expect(r.to, JSON.stringify(t)).toContain("google=failed");
      expect(await me(r.b)).toBeNull();
    }
  });
  test("giving up at Google goes back to the page in silence", async () => {
    const b = new Client(c.app);
    const state = new URL(await start(b)).searchParams.get("state");
    const to = await go(b, `/login/google/callback?state=${state}&error=access_denied`);
    expect(to).toContain("google=canceled");
    expect((await b.req("GET", to)).body).not.toContain('class="note');
  });
  test("it never leaves for another site", async () => {
    for (const bad of ["https://evil.test", "//evil.test"])
      ok(await new Client(c.app).req("GET", `/login/google?return_to=${encodeURIComponent(bad)}`), 400);
  });
});

describe("the button", () => {
  const page = async (to: string) => (await new Client(c.app).req("GET", `/login?return_to=${encodeURIComponent(to)}`)).body;
  const app = () => `/authorize?client_id=${f.clientId}`;
  test("each application can hide it, and then the address does not work for it either", async () => {
    expect(await page(app())).toContain("Continuar com o Google");
    ok(await owner.req("PATCH", `/admin/apps/${f.app}`, { json: { googleLogin: false } }));
    expect(await page(app())).not.toContain("Continuar com o Google");
    expect(await start(new Client(c.app), app())).toStartWith("/login?");
    expect(await page("/console/")).toContain("Continuar com o Google");
    ok(await owner.req("PATCH", `/admin/apps/${f.app}`, { json: { googleLogin: true } }));
  });
  test('"Confirme que é você" does not take Google: it signs in without asking for anything', async () => {
    const id = await user("only@gmail.com");
    const { b } = await signIn({ sub: "g-only", email: "only@gmail.com" });
    const q = `${app()}&redirect_uri=http://x.test/cb&response_type=code&scope=openid&code_challenge=${"a".repeat(43)}&code_challenge_method=S256`;
    const ask = await go(b, `${q}&max_age=3600`); // just signed in, but only with Google
    expect(ask).toStartWith("/login?return_to=");
    const p = (await b.req("GET", ask)).body;
    expect(p).toContain("Confirme que é você");
    expect(p).not.toContain("Continuar com o Google");
    expect(p).toContain("não tem senha?");
    expect(await start(b, new URL(ask, "http://x").searchParams.get("return_to")!)).toStartWith("/login?");
    expect(await go(b, q)).toContain("error=access_denied"); // an ordinary sign-in goes on (this person has no access)
    expect(await me(b)).toBe(id);
  });
  test("a server without Google has no button and no route", async () => {
    const plain = await setup();
    const b = new Client(plain.app);
    expect((await b.req("GET", "/login")).body).not.toContain("Google");
    expect(await start(b)).toStartWith("/login?");
    await plain.app.close();
  });
});

describe("connecting from the Security page", () => {
  const connect = async (b: Client, who: Person) => {
    person = who;
    const r = await b.req("POST", "/me/google");
    ok(r);
    return go(b, atGoogle(r.json().redirect));
  };
  test("any Google account, also with another address; then disconnect", async () => {
    const id = await user("sec@corp.test", { password: true });
    const b = await new Client(c.app).login("sec@corp.test", PASS);
    expect((await b.req("GET", "/me/google")).json()).toEqual({ enabled: true, connected: null });
    expect(await connect(b, { sub: "g-sec", email: "pessoal@gmail.com" })).toBe("/console/profile?google=linked");
    expect((await b.req("GET", "/me/google")).json().connected.email).toBe("pessoal@gmail.com");
    expect((await c.services.users.byId(id))!.emailVerifiedAt).toBeNull(); // it proved another address
    expect(await me((await signIn({ sub: "g-sec", email: "pessoal@gmail.com" })).b)).toBe(id);
    ok(await b.req("POST", "/me/google"), 409);
    ok(await b.req("DELETE", "/me/google"), 204);
    ok(await b.req("DELETE", "/me/google"), 404);
    expect((await signIn({ sub: "g-sec", email: "pessoal@gmail.com" })).to).toContain("google=unknown");
  });
  test("a Google account of someone else is refused", async () => {
    await user("one@gmail.com", { password: true, verified: true });
    await signIn({ sub: "g-one", email: "one@gmail.com" });
    const id = await user("two@corp.test", { password: true });
    const b = await new Client(c.app).login("two@corp.test", PASS);
    expect(await connect(b, { sub: "g-one", email: "one@gmail.com" })).toBe("/console/profile?google=taken");
    expect(await c.services.federation.of(id)).toBeNull();
  });
  test("another person signed in meanwhile: nothing is connected", async () => {
    const id = await user("swap@corp.test", { password: true });
    await user("swap2@corp.test", { password: true });
    const b = await new Client(c.app).login("swap@corp.test", PASS);
    person = { sub: "g-swap", email: "swap@gmail.com" };
    const url = atGoogle((await b.req("POST", "/me/google")).json().redirect);
    await b.login("swap2@corp.test", PASS);
    expect(await go(b, url)).toBe("/console/profile?google=failed");
    expect(await c.services.federation.of(id)).toBeNull();
  });
  test("the only way in cannot be removed by the person; staff can", async () => {
    const id = await user("solo@gmail.com");
    const { b } = await signIn({ sub: "g-solo", email: "solo@gmail.com" });
    b.csrf = (await b.req("GET", "/admin/session")).json().csrfToken;
    const r = await b.req("DELETE", "/me/google");
    ok(r, 409);
    expect(r.json().error.message).toContain("only way into this account");
    ok(await owner.req("POST", `/admin/users/${id}/reset-factors`, { json: { factors: ["google"] } }));
    expect(await c.services.federation.of(id)).toBeNull();
    expect(await me(b)).toBeNull();
  });
});
