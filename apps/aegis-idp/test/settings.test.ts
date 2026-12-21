import { afterAll, beforeAll, expect, test } from "bun:test";
import { Client, type Ctx, giveAegis, setup } from "./helpers";

let c: Ctx, owner: Client;
const OWNER = ["owner@example.com", "owner-password-123"] as const;
const SMTP = { host: "smtp.example.test", port: 2525, user: "aegis", password: "s3cret-pass", from: "Aegis <no-reply@example.test>" };

// no mailer passed: the app uses the one that reads the settings
beforeAll(async () => {
  c = await setup({ HELP_URL: "https://example.test/env-help" });
  owner = await new Client(c.app).login(...OWNER);
});
afterAll(() => c.app.close());

test("one field changed over the env's SMTP keeps the env's password", async () => {
  const d = await setup({
    SMTP_HOST: "smtp.env.test",
    SMTP_USER: "envuser",
    SMTP_PASSWORD: "env-pass-123",
    MAIL_FROM: "Env <e@example.test>",
  });
  try {
    const o = await new Client(d.app).login(...OWNER);
    const r = await o.req("PUT", "/admin/settings/smtp", {
      json: { host: "smtp.env.test", port: 2525, user: "envuser", from: "Novo <e@example.test>" },
    });
    expect(r.json().smtp).toMatchObject({ from: "Novo <e@example.test>", passwordSet: true });
  } finally {
    await d.app.close();
  }
});

test("the SMTP saved here replaces the env whole, and its password never comes back", async () => {
  const before = (await owner.req("GET", "/admin/settings")).json();
  expect(before.smtpSource).toBe("env");
  const r = await owner.req("PUT", "/admin/settings/smtp", { json: SMTP });
  expect(r.statusCode, r.body).toBe(200);
  expect(r.json().smtp).toEqual({ host: SMTP.host, port: 2525, user: "aegis", from: SMTP.from, passwordSet: true });
  expect(r.body).not.toContain(SMTP.password);
  const row = await c.services.db.systemSetting.findUnique({ where: { key: "smtp" } });
  expect(JSON.stringify(row?.value)).not.toContain(SMTP.password); // sealed
  expect((await owner.req("GET", "/admin/session")).json().mailEnabled).toBe(true);

  // a new host without a password keeps the one saved here
  const { password: _, ...noPw } = SMTP;
  expect((await owner.req("PUT", "/admin/settings/smtp", { json: { ...noPw, host: "smtp2.example.test" } })).json().smtp.passwordSet).toBe(
    true,
  );
  // back to the env: nothing of the console stays
  const back = (await owner.req("DELETE", "/admin/settings/smtp")).json();
  expect(back.smtpSource).toBe("env");
  expect(await c.services.db.systemSetting.count({ where: { key: "smtp" } })).toBe(0);
  const ev = await c.services.db.auditEvent.findMany({ where: { action: "settings.update", targetId: "smtp" } });
  expect(ev).toHaveLength(3);
  expect(JSON.stringify(ev.map((e) => e.metadata))).not.toContain(SMTP.password);
});

test("the links under the sign-in page change without a restart", async () => {
  expect((await new Client(c.app).req("GET", "/login")).body).toContain("https://example.test/env-help");
  const r = await owner.req("PUT", "/admin/settings/links", { json: { privacyUrl: "https://example.test/privacy" } });
  expect(r.statusCode, r.body).toBe(200);
  const page = (await new Client(c.app).req("GET", "/login")).body;
  expect(page).toContain("https://example.test/privacy");
  expect(page).not.toContain("env-help"); // the console's links replace the env's whole
  expect((await owner.req("PUT", "/admin/settings/links", { json: { helpUrl: "http://example.test" } })).statusCode).toBe(400);
  await owner.req("DELETE", "/admin/settings/links");
  expect((await new Client(c.app).req("GET", "/login")).body).toContain("env-help");
});

test("only full access: the permission alone is not enough", async () => {
  const u = await c.services.users.create({ email: "perm@settings.test", name: "Perm" });
  await c.services.credentials.setPassword(u.id, "correct-horse-battery-1");
  await giveAegis(c, u.id, ["permissions:manage"]);
  const cl = await new Client(c.app).login("perm@settings.test", "correct-horse-battery-1");
  expect((await cl.req("GET", "/admin/settings")).statusCode).toBe(403);
  expect((await cl.req("PUT", "/admin/settings/feedback", { json: { url: "https://hooks.example.test/f" } })).statusCode).toBe(403);
});
