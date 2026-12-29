import { afterAll, beforeAll, expect, test } from "bun:test";
import { knownBrowser } from "../src/common/known-browser";
import { fakeMailer } from "../src/common/mailer";
import { deviceName } from "../src/common/origin";
import { Client, type Ctx, newAuthenticator, setup } from "./helpers";

// The email about a sign-in in a browser the person never used. Google: test/google.test.ts.
const PASS = "a-good-password-1";
const WIN = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36";
const mail = fakeMailer();
let c: Ctx;
beforeAll(async () => {
  c = await setup({}, undefined, { mailer: mail.mailer });
});
afterAll(() => c.app.close());

const person = async (email: string) => {
  const u = await c.services.users.create({ email, name: "P" });
  await c.services.credentials.setPassword(u.id, PASS);
  return u.id;
};
const signIn = (cl: Client, email: string, password = PASS, ua = WIN) =>
  cl.req("POST", "/admin/session", { json: { email, password }, headers: { "user-agent": ua } });
/** the alerts to this person; the mail goes out after the answer */
const alerts = async (to: string) => {
  await Bun.sleep(150);
  return mail.alerts.filter((m) => m.to === to);
};

test("a new browser sends one email that says when, where and what to do; the same browser sends no other", async () => {
  await person("ana@new.test");
  const cl = new Client(c.app);
  expect((await signIn(cl, "ana@new.test", "wrong-password-1")).statusCode).toBe(401);
  expect(await alerts("ana@new.test")).toHaveLength(0);
  expect((await signIn(cl, "ana@new.test")).statusCode).toBe(200);
  const [m] = await alerts("ana@new.test");
  expect(m!.subject).toBe("Novo acesso à sua conta: Aegis");
  expect(m!.text).toMatch(/Quando: \d\d\/\d\d\/\d{4}, \d\d:\d\d \(horário de Brasília\)/);
  expect(m!.text).toContain("Onde: Chrome no Windows, IP 127.0.0.1");
  expect(m!.text).toContain("https://auth.test/forgot\n");
  await cl.req("DELETE", "/admin/session");
  expect((await signIn(cl, "ana@new.test")).statusCode).toBe(200);
  expect(await alerts("ana@new.test")).toHaveLength(1);
  await signIn(new Client(c.app), "ana@new.test"); // another browser
  expect(await alerts("ana@new.test")).toHaveLength(2);
});

test("two people on one computer: neither is new again when they take turns", async () => {
  await person("bia@new.test");
  await person("caio@new.test");
  const cl = new Client(c.app);
  for (const who of ["bia", "caio", "bia", "caio"]) await signIn(cl, `${who}@new.test`);
  expect(await alerts("bia@new.test")).toHaveLength(1);
  expect(await alerts("caio@new.test")).toHaveLength(1);
});

test("a passkey sign-in counts too, and what the client calls itself never reaches the email", async () => {
  await person("davi@new.test");
  const first = new Client(c.app);
  const r = await signIn(first, "davi@new.test", PASS, "https://evil.test/x");
  first.csrf = r.json().csrfToken;
  const key = newAuthenticator();
  await first.stepUp(key);
  await first.passkeyLogin(key); // the password marked this browser
  const [m, more] = await alerts("davi@new.test");
  expect(more).toBeUndefined();
  expect(m!.text).toContain("Onde: navegador desconhecido, IP");
  expect(m!.text).not.toContain("evil");
  const other = await new Client(c.app).passkeyLogin(key);
  await other.passkeyLogin(key);
  expect(await alerts("davi@new.test")).toHaveLength(2);
});

test("an application with its own brand signs the email", async () => {
  await person("eva@new.test");
  const owner = await new Client(c.app).login("owner@example.com", "owner-password-123");
  const json = { slug: "ramais", name: "Ramais", redirectUris: ["https://ramais.test/cb"] };
  const { id, clientId } = (await owner.req("POST", "/admin/apps", { json })).json();
  expect((await owner.req("PATCH", `/admin/apps/${id}`, { json: { brandColor: "#0a7d4b" } })).statusCode).toBe(200);
  const cl = new Client(c.app);
  const form = { email: "eva@new.test", password: PASS, _csrf: await cl.pageCsrf(), return_to: `/authorize?client_id=${clientId}` };
  expect((await cl.req("POST", "/login", { form })).statusCode).toBe(303);
  const [m] = await alerts("eva@new.test");
  expect(m).toMatchObject({ fromName: "Ramais", subject: "Novo acesso à sua conta: Ramais" });
  expect(m!.text).toContain(`https://auth.test/forgot?app=${clientId}\n`);
});

test("a mail server that fails does not stop the sign-in; a login that is no address gets nothing", async () => {
  const send = mail.mailer.send;
  mail.mailer.send = () => Promise.reject(new Error("smtp down"));
  await person("fabi@new.test");
  expect((await signIn(new Client(c.app), "fabi@new.test")).statusCode).toBe(200);
  await Bun.sleep(100);
  mail.mailer.send = send;
  const { id } = await c.services.users.create({ email: "gil@new.test", name: "P" });
  await c.services.db.user.update({ where: { id }, data: { email: "gil" } });
  await c.services.credentials.setPassword(id, PASS);
  expect((await signIn(new Client(c.app), "gil")).statusCode).toBe(200);
  expect(await alerts("gil")).toHaveLength(0);
});

test("the mark: up to 5 people, the last ones; the old cookie of one person still counts; no other person's", () => {
  const k = knownBrowser("secret");
  const old = k.issue(undefined, "u0"); // the old format is one mark
  expect(old).not.toContain(".");
  expect([k.is(old, "u0"), k.is(old, "u1"), k.is(undefined, "u0"), k.is("", "u0")]).toEqual([true, false, false, false]);
  const full = ["u1", "u2", "u3", "u4", "u5"].reduce((cookie, u) => k.issue(cookie, u), old);
  expect(["u0", "u1", "u2", "u3", "u4", "u5"].map((u) => k.is(full, u))).toEqual([false, true, true, true, true, true]);
  expect(k.issue(full, "u5")).toBe(full);
  expect(k.issue("junk.".repeat(1000), "u0")).toBe(old);
  expect(knownBrowser("other").is(old, "u0")).toBe(false);
});

test("the device in words", () => {
  expect(deviceName(WIN)).toBe("Chrome no Windows");
  for (const ua of [undefined, "", "curl/8.4.0"]) expect(deviceName(ua)).toBe("navegador desconhecido");
});
