import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { clientIdOf, inkOn } from "../src/common/brand";
import { fakeMailer } from "../src/common/mailer";
import { Client, type Ctx, setup } from "./helpers";

// An application with a brand signs its people in with its own name, icon and color: no Aegis anywhere on the way.
let c: Ctx, owner: Client;
const mail = fakeMailer();
const f = { id: "", clientId: "", secret: "", plain: "" };
const ok = (r: { statusCode: number; body: string }, code = 200) => expect(r.statusCode, r.body).toBe(code);
const authorize = (clientId: string) => `/authorize?response_type=code&client_id=${clientId}&scope=openid`;
const html = async (url: string) => (await c.app.inject({ method: "GET", url })).body;
const back = (p: string) => encodeURIComponent(p);
/** what a person reads: without the styles and the addresses of the page's own files */
const seen = (b: string) => b.replace(/<style[\s\S]*?<\/style>/g, "").replace(/\/static\/[^"]*/g, "");

beforeAll(async () => {
  c = await setup({}, undefined, { mailer: mail.mailer });
  owner = await new Client(c.app).login("owner@falevox.com.br", "owner-password-123");
  const make = async (slug: string, name: string) =>
    (
      await owner.req("POST", "/admin/apps", { json: { slug, name, confidential: true, redirectUris: ["http://sofon.test:4100/cb"] } })
    ).json();
  const a = await make("sofon", "Sofon <i>");
  Object.assign(f, { id: a.id, clientId: a.clientId, secret: a.clientSecret, plain: (await make("plain", "Plain")).clientId });
  ok(await owner.req("PATCH", `/admin/apps/${a.id}`, { json: { brandColor: "#f97316", provisioning: true } }));
});
afterAll(async () => {
  await c.app.close();
});

describe("the pages", () => {
  test("every page on the way carries the app's name and color, escaped, and not the Aegis logo", async () => {
    const pages = [
      `/login?return_to=${back(authorize(f.clientId))}`,
      `/forgot?return_to=${back(authorize(f.clientId))}`,
      `/forgot?app=${f.clientId}`,
      `/password?app=${f.clientId}`,
      `/invite?app=${f.clientId}`,
      `/login?return_to=${back(`/invite?app=${f.clientId}`)}`,
    ];
    for (const p of pages) {
      const b = await html(p);
      expect(b, p).toContain("--accent:#f97316");
      expect(b, p).toContain("--accent-text:#000000");
      expect(b, p).toContain("Sofon &lt;i&gt;");
      expect(b, p).not.toContain("Sofon <i>");
      expect(seen(b), p).not.toContain("Aegis");
      expect(b, p).not.toContain('src="/static/theme.js'); // the console's own appearance stays out
    }
  });
  test("step-up and recovery codes too", async () => {
    const u = await c.services.users.create({ email: "s@brand.test", name: "S" });
    await c.services.credentials.setPassword(u.id, "a-good-password-1");
    const cl = new Client(c.app);
    ok(await cl.req("POST", "/admin/session", { json: { email: "s@brand.test", password: "a-good-password-1" } }));
    for (const p of ["/login/stepup", "/login/recovery-codes"]) {
      const b = (await cl.req("GET", `${p}?return_to=${back(authorize(f.clientId))}`)).body;
      expect(b, p).toContain("--accent:#f97316");
      expect(seen(b), p).not.toContain("Aegis");
    }
  });
  test("without a brand, with an unknown app, and after the app is suspended: the Aegis look", async () => {
    const aegis = async (p: string) => {
      const b = await html(p);
      expect(b, p).toContain("logo-horizontal-claro.svg");
      expect(b, p).not.toContain("--accent:#f97316");
    };
    for (const p of ["/login", `/login?return_to=${back(authorize(f.plain))}`, "/forgot?app=nope", `/login?return_to=${back("/console/")}`])
      await aegis(p);
    ok(await owner.req("POST", `/admin/apps/${f.id}/suspend`));
    await aegis(`/login?return_to=${back(authorize(f.clientId))}`);
    ok(await owner.req("POST", `/admin/apps/${f.id}/unsuspend`));
  });
  test("a wrong password without scripts keeps the look", async () => {
    const cl = new Client(c.app);
    await cl.pageCsrf();
    const r = await cl.req("POST", "/login", {
      form: { email: "x@x.test", password: "no", _csrf: cl.csrf, return_to: authorize(f.clientId) },
    });
    ok(r, 401);
    expect(r.body).toContain("--accent:#f97316");
  });
});

describe("the links and emails", () => {
  test("an app's new person: the mail speaks for the app, and the link keeps its look and leads back to it", async () => {
    const t = (
      await new Client(c.app).req("POST", "/token", {
        form: { grant_type: "client_credentials", client_id: f.clientId, client_secret: f.secret },
      })
    ).json();
    const v1 = (url: string, json: unknown) =>
      new Client(c.app).req("POST", `/v1${url}`, { json, headers: { authorization: `Bearer ${t.access_token}` } });
    ok(await owner.req("POST", `/admin/apps/${f.id}/roles`, { json: { name: "agent" } }), 201);
    const org = (await v1("/orgs", { name: "Acme", external_ref: "1" })).json().id;
    ok(await v1(`/orgs/${org}/members`, { email: "new@brand.test", name: "N", roles: ["agent"], delivery: "email" }), 201);
    const m = mail.sent.at(-1)!;
    expect(m.fromName).toBe("Sofon <i>");
    expect(`${m.subject}${m.text}`).not.toContain("Aegis");
    expect(m.text).toContain(`https://auth.test/password?app=${f.clientId}#aegis_pwd_`);
    expect(await html(`/password?app=${f.clientId}`)).toContain('href="http://sofon.test:4100"');
    ok(await v1(`/orgs/${org}/members`, { email: "s@brand.test", name: "S", roles: ["agent"], delivery: "email" }), 202);
    expect(mail.sent.at(-1)!).toMatchObject({ to: "s@brand.test", fromName: "Sofon <i>" });
    expect(mail.sent.at(-1)!.text).toContain(`https://auth.test/invite?app=${f.clientId}#aegis_inv_`);
  });
  test("forgot my password from the app's page", async () => {
    const n = mail.sent.length;
    const cl = new Client(c.app);
    await cl.pageCsrf();
    ok(await cl.req("POST", "/password/forgot", { json: { email: "s@brand.test", app: f.clientId } }));
    for (let i = 0; i < 100 && mail.sent.length === n; i++) await Bun.sleep(20);
    expect(mail.sent.at(-1)!).toMatchObject({ to: "s@brand.test", fromName: "Sofon <i>" });
    expect(mail.sent.at(-1)!.text).not.toContain("Aegis");
    expect(mail.sent.at(-1)!.text).toContain(`?app=${f.clientId}#`);
  });
});

describe("the setting", () => {
  test("only a #rrggbb color; null goes back to the Aegis look", async () => {
    for (const bad of ["red", "#fff", "#12345g", "#f97316;}body{display:none", ""])
      ok(await owner.req("PATCH", `/admin/apps/${f.id}`, { json: { brandColor: bad } }), 400);
    const r = await owner.req("PATCH", `/admin/apps/${f.id}`, { json: { brandColor: null } });
    expect(r.json().brandColor).toBeNull();
    expect(await html(`/login?return_to=${back(authorize(f.clientId))}`)).toContain("logo-horizontal-claro.svg");
  });
  test("text on the color is readable", () => {
    expect([inkOn("#ffffff"), inkOn("#fde047"), inkOn("#1e3a8a"), inkOn("#000000")]).toEqual(["#000000", "#000000", "#ffffff", "#ffffff"]);
  });
  test("a return_to inside a return_to has an end", () => {
    let p = authorize("app_x");
    for (let i = 0; i < 3; i++) p = `/login?return_to=${back(p)}`;
    expect(clientIdOf(p)).toBe("app_x");
    expect(clientIdOf(`/login?return_to=${back(p)}`)).toBeNull();
    expect(clientIdOf("//evil")).toBeNull();
  });
});
