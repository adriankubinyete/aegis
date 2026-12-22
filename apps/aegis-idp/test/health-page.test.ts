import { afterAll, beforeAll, expect, test } from "bun:test";
import { Client, type Ctx, giveAegis, setup } from "./helpers";

let c: Ctx, owner: Client;
beforeAll(async () => {
  c = await setup();
  owner = await new Client(c.app).login("owner@example.com", "owner-password-123");
});
afterAll(async () => {
  await c.app.close();
});

test("the health page's numbers: health:read only; sign-ins per hour from the audit, every hour of the day", async () => {
  const bad = await c.app.inject({
    method: "POST",
    url: "/admin/session",
    payload: { email: "owner@example.com", password: "wrong-password-1" },
  });
  expect(bad.statusCode).toBe(401);
  const r = await owner.req("GET", "/admin/health/metrics");
  expect(r.statusCode, r.body).toBe(200);
  const b = r.json();
  expect(b.logins).toHaveLength(24);
  expect(b.logins.at(-1).failed).toBeGreaterThanOrEqual(1);
  expect(b.logins.at(-1).ok).toBeGreaterThanOrEqual(1);
  expect(b.webhooks).toMatchObject({ pending: expect.any(Number), failed24h: 0, failing: [] });
  expect(b.instance.redis).toBe(false);
  expect(b.signingKeySince).not.toBeNull();
  expect(Array.isArray(b.routes)).toBe(true);

  const u = await c.services.users.create({ email: "nohealth@h.test", name: "No" });
  await c.services.credentials.setPassword(u.id, "a-good-password-1");
  await giveAegis(c, u.id, ["users:read"]);
  const someone = await new Client(c.app).login("nohealth@h.test", "a-good-password-1");
  expect((await someone.req("GET", "/admin/health/metrics")).statusCode).toBe(403);
  expect((await someone.req("GET", "/admin/logs")).statusCode).toBe(403);
  const logs = await owner.req("GET", "/admin/logs?level=warn&limit=5");
  expect(logs.statusCode, logs.body).toBe(200);
  expect(logs.json()).toMatchObject({ available: expect.any(Boolean), items: expect.any(Array) });
});
