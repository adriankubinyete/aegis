import { afterAll, beforeAll, beforeEach, expect, test } from "bun:test";
import { createHash, randomBytes } from "node:crypto";
import { createAegis } from "../../../packages/sdk/src/index";
import { Client, type Ctx, setup } from "./helpers";

// Leaving Aegis, or an application it controls, leaves everything; leaving an integrated one leaves only it.
const PASS = "a-good-password-1";
const CB = "http://app.test/cb";
let c: Ctx, owner: Client;
type Hit = { app: string; type: string | null; token: string };
const hits: Hit[] = [];
let answer = 200;
// the receiver of every application, and the issuer's keys for the SDK
const server: ReturnType<typeof Bun.serve> = Bun.serve({
  port: 0,
  async fetch(req): Promise<Response> {
    const { pathname } = new URL(req.url);
    if (pathname === "/jwks.json") return Response.json((await c.app.inject("/jwks.json")).json());
    const form = new URLSearchParams(await req.text());
    hits.push({ app: pathname.slice(1), type: req.headers.get("content-type"), token: form.get("logout_token") ?? "" });
    return new Response(null, { status: answer });
  },
});
const base = `http://localhost:${server.port}`;
type App = { id: string; clientId: string };
const apps = {} as Record<"crm" | "desk" | "scale" | "deaf", App>;
const ok = (r: { statusCode: number; body: string }, code = 200) => expect(r.statusCode, r.body).toBe(code);

beforeAll(async () => {
  c = await setup({ ISSUER: base, WEBAUTHN_RP_ID: "auth.test", WEBAUTHN_ORIGINS: "https://auth.test" });
  owner = await new Client(c.app).login("owner@example.com", "owner-password-123");
  const org = (await owner.req("POST", "/admin/orgs", { json: { slug: "out", name: "Out" } })).json().id;
  const u = await c.services.users.create({ email: "p@out.test", name: "P" });
  await c.services.credentials.setPassword(u.id, PASS);
  const m = await c.services.orgs.addMember(org, u.id, "MEMBER");
  for (const slug of ["crm", "desk", "scale", "deaf"] as const) {
    const kind = slug === "scale" ? "INTEGRATED" : "CONTROLLED";
    const json = { slug, name: slug.toUpperCase(), kind, redirectUris: [CB], postLogoutRedirectUris: ["http://app.test/bye"] };
    const a: App = (await owner.req("POST", "/admin/apps", { json })).json();
    apps[slug] = a;
    if (slug !== "deaf") ok(await owner.req("PATCH", `/admin/apps/${a.id}`, { json: { backchannelLogoutUri: `${base}/${slug}` } }));
    ok(await owner.req("PUT", `/admin/orgs/${org}/apps/${a.id}`));
    ok(await owner.req("PUT", `/admin/orgs/${org}/members/${m.id}/apps/${a.id}`, { json: { roleIds: [] } }));
  }
});
beforeEach(async () => {
  answer = 200;
  await c.services.webhooks.flush();
  hits.length = 0;
});
afterAll(async () => {
  await c.app.close();
  server.stop(true);
});

const signIn = () => new Client(c.app).login("p@out.test", PASS);
/** enters an application with the session of this browser */
const enter = async (cl: Client, a: App, scope = "openid profile offline_access") => {
  const verifier = randomBytes(32).toString("base64url");
  const code_challenge = createHash("sha256").update(verifier).digest("base64url");
  const q = { response_type: "code", client_id: a.clientId, redirect_uri: CB, scope, code_challenge, code_challenge_method: "S256" };
  const r = await cl.req("GET", `/authorize?${new URLSearchParams(q)}`);
  ok(r, 303);
  const code = new URL(String(r.headers.location)).searchParams.get("code")!;
  const form = { grant_type: "authorization_code", client_id: a.clientId, redirect_uri: CB, code, code_verifier: verifier };
  const t = await cl.req("POST", "/token", { form });
  ok(t);
  return t.json() as { id_token: string; refresh_token?: string };
};
const claims = (jwt: string) => JSON.parse(Buffer.from(jwt.split(".")[1]!, "base64url").toString());
const refresh = async (a: App, refresh_token?: string) =>
  (
    await new Client(c.app).req("POST", "/token", {
      form: { grant_type: "refresh_token", client_id: a.clientId, refresh_token: refresh_token! },
    })
  ).statusCode;
const told = async () => {
  await c.services.webhooks.flush();
  return hits.splice(0).sort((a, b) => a.app.localeCompare(b.app));
};
const signedIn = async (cl: Client) => (await cl.req("GET", "/admin/session")).statusCode === 200;

test("leaving a controlled application leaves everything, and tells each one with a token the SDK accepts", async () => {
  const [cl, phone] = [await signIn(), await signIn()];
  const crm = await enter(cl, apps.crm);
  await enter(cl, apps.crm); // entered twice: told once
  await enter(cl, apps.desk, "openid"); // no refresh token
  const scale = await enter(cl, apps.scale);
  await enter(cl, apps.deaf);
  const other = await enter(phone, apps.crm);
  const r = await cl.req("GET", `/logout?id_token_hint=${crm.id_token}&post_logout_redirect_uri=http://app.test/bye`);
  ok(r, 303);
  expect(r.headers.location).toBe("http://app.test/bye");
  expect([await signedIn(cl), await signedIn(phone)]).toEqual([false, true]);
  expect([await refresh(apps.scale, scale.refresh_token), await refresh(apps.crm, other.refresh_token)]).toEqual([400, 200]);
  const got = await told();
  expect(got.map((h) => h.app)).toEqual(["crm", "desk", "scale"]);
  const { sid, sub } = claims(crm.id_token);
  for (const h of got) {
    const { clientId } = apps[h.app as "crm"];
    expect(h.type).toBe("application/x-www-form-urlencoded");
    expect(await createAegis({ issuer: base, clientId, redirectUri: CB }).verifyLogoutToken(h.token)).toEqual({ sub, sid });
    const p = claims(h.token);
    expect(p.exp - p.iat).toBe(120);
    expect(Object.keys(p).sort()).toEqual(["aud", "events", "exp", "iat", "iss", "jti", "sid", "sub"]);
  }
  const sdk = createAegis({ issuer: base, clientId: apps.crm.clientId, redirectUri: CB });
  await expect(sdk.verifyLogoutToken(got[1]!.token)).rejects.toThrow(); // another application's
  await expect(sdk.verifyLogoutToken(crm.id_token)).rejects.toThrow(); // an id_token is not a logout token
  await expect(sdk.verifyAccessToken(got[0]!.token)).rejects.toThrow("not an access token");
});

test("leaving an integrated application leaves only it", async () => {
  const cl = await signIn();
  const scale = await enter(cl, apps.scale);
  const crm = await enter(cl, apps.crm);
  const page = await cl.req("GET", `/logout?id_token_hint=${scale.id_token}`);
  ok(page);
  expect(page.body).toContain("Sessão encerrada");
  expect(page.body).toContain("Você saiu de <strong>SCALE</strong>.");
  expect(page.body).toContain(`href="${new URL(CB).origin}">Entrar novamente`); // the application, not Aegis
  expect(await signedIn(cl)).toBe(true);
  expect([await refresh(apps.scale, scale.refresh_token), await refresh(apps.crm, crm.refresh_token)]).toEqual([400, 200]);
  expect(await told()).toEqual([]);
  // and Aegis still tells it later: its own session may be open
  await cl.req("DELETE", "/admin/session");
  expect((await told()).map((h) => h.app)).toEqual(["crm", "scale"]);
});

test("leaving Aegis tells everyone: from the console, and from /logout with no or a bad hint", async () => {
  for (const leave of ["console", "/logout", "/logout?id_token_hint=nope"]) {
    const cl = await signIn();
    const crm = await enter(cl, apps.crm);
    if (leave === "console") ok(await cl.req("DELETE", "/admin/session"), 204);
    else {
      const page = await cl.req("GET", leave);
      ok(page);
      expect(page.body).toContain("Você saiu da sua conta com segurança.");
      expect(page.body).toContain('href="/login">Entrar novamente');
    }
    expect(await signedIn(cl)).toBe(false);
    expect(await refresh(apps.crm, crm.refresh_token)).toBe(400);
    expect((await told()).map((h) => h.app)).toEqual(["crm"]);
  }
});

test("while the application is down: each session waits on its own, and a late token is still good", async () => {
  answer = 503;
  const sids = [];
  for (const cl of [await signIn(), await signIn()]) {
    sids.push(claims((await enter(cl, apps.crm)).id_token).sid);
    await cl.req("DELETE", "/admin/session");
  }
  const first = await told();
  expect(first).toHaveLength(2);
  answer = 200;
  expect(await told()).toEqual([]); // not before its time
  await Bun.sleep(1100); // the token says seconds
  await c.services.db.webhookDelivery.updateMany({ where: { deliveredAt: null }, data: { nextAt: new Date(0) } });
  const again = (await told()).map((h) => claims(h.token));
  expect(again.map((p) => p.sid).sort()).toEqual(sids.sort());
  for (const p of again) expect(p.iat).toBeGreaterThan(claims(first[0]!.token).iat);
  // the webhook card of the application is about webhooks only
  expect((await owner.req("GET", `/admin/apps/${apps.crm.id}/webhook`)).json()).toMatchObject({ pending: 0, failed: 0, recent: [] });
});

test("an application that stopped listening is not called, and nothing waits for it", async () => {
  const cl = await signIn();
  await enter(cl, apps.desk);
  await cl.req("DELETE", "/admin/session");
  ok(await owner.req("PATCH", `/admin/apps/${apps.desk.id}`, { json: { backchannelLogoutUri: null } }));
  expect(await told()).toEqual([]);
  expect(await c.services.db.webhookDelivery.count({ where: { deliveredAt: null } })).toBe(0);
});

test("the address: absolute, without credentials or fragment, and bounded; discovery says it is there", async () => {
  for (const bad of ["x", "ftp://a.test", "https://u:p@a.test/", "https://a.test/#x", `https://a.test/${"x".repeat(2000)}`])
    ok(await owner.req("PATCH", `/admin/apps/${apps.deaf.id}`, { json: { backchannelLogoutUri: bad } }), 400);
  expect((await owner.req("GET", "/.well-known/openid-configuration")).json()).toMatchObject({
    backchannel_logout_supported: true,
    backchannel_logout_session_supported: true,
  });
});
