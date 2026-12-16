import { afterAll, beforeAll, expect, test } from "bun:test";
import { lastDays } from "../src/overview/service";
import { Client, type Ctx, setup } from "./helpers";

let c: Ctx, owner: Client, boss: Client, plain: Client;
const PW = "correct-horse-battery-1";
const f: Record<string, string> = {};
const ok = (r: { statusCode: number; body: string }, code = 200) => expect(r.statusCode, r.body).toBe(code);
const HOUR = 3_600_000;

async function person(email: string, role?: "OWNER" | "MEMBER") {
  const u = await c.services.users.create({ email, name: email });
  await c.services.credentials.setPassword(u.id, PW);
  if (role) await c.services.orgs.addMember(f.org!, u.id, role);
  return u.id;
}
const overview = async (cl: Client, orgId?: string) => {
  const r = await cl.req("GET", `/admin/overview${orgId ? `?orgId=${orgId}` : ""}`);
  ok(r);
  return r.json();
};

beforeAll(async () => {
  c = await setup();
  owner = await new Client(c.app).login("owner@falevox.com.br", "owner-password-123");
  f.org = (await owner.req("POST", "/admin/orgs", { json: { slug: "ovacme", name: "Acme" } })).json().id;
  f.other = (await owner.req("POST", "/admin/orgs", { json: { slug: "ovother", name: "Other" } })).json().id;
  f.boss = await person("boss@ov.test", "OWNER");
  f.plain = await person("plain@ov.test", "MEMBER");
  f.app = (
    await owner.req("POST", "/admin/apps", { json: { slug: "ovapp", name: "App", redirectUris: ["http://localhost/cb"] } })
  ).json().id;
  const { db } = c.services;
  const now = Date.now();
  const event = (orgId: string, actorId: string, ago: number, action = "oidc.authorize") => ({
    action,
    orgId,
    actorId,
    at: new Date(now - ago),
  });
  await db.auditEvent.createMany({
    data: [
      event(f.org!, f.boss!, 0),
      event(f.org!, f.boss!, 0),
      event(f.org!, f.plain!, 0),
      event(f.org!, f.plain!, 5 * 24 * HOUR),
      event(f.org!, f.plain!, 40 * 24 * HOUR), // too old
      event(f.org!, f.plain!, 0, "org.update"), // not a sign-in
      event(f.other!, f.boss!, 0), // another org
    ],
  });
  const inv = (email: string, hours: number, more = {}) => ({ orgId: f.org!, email, expiresAt: new Date(now + hours * HOUR), ...more });
  await db.invitation.createMany({
    data: [
      inv("a@ov.test", 100),
      inv("b@ov.test", 24),
      inv("c@ov.test", -24),
      inv("d@ov.test", -24 * 60), // expired long ago
      inv("e@ov.test", 24, { revokedAt: new Date() }),
    ],
  });
  boss = await new Client(c.app).login("boss@ov.test", PW);
  plain = await new Client(c.app).login("plain@ov.test", PW);
});
afterAll(() => c.app.close());

test("30 days ending today in São Paulo, across midnight UTC and the turn of the year", () => {
  const days = lastDays(new Date("2027-01-02T01:30:00Z")); // still January 1st there
  expect(days).toHaveLength(30);
  expect(days.at(-1)).toBe("2027-01-01");
  expect(days[0]).toBe("2026-12-03");
});

test("the org owner gets the org's numbers only", async () => {
  const o = await overview(boss, f.org);
  expect(o).toMatchObject({ members: 2, users: null, orgs: null, invites: { pending: 2, expiringSoon: 1, expired: 1 } });
  expect(o.access).toMatchObject({ total: 4, people: 2 });
  expect(o.access.days).toHaveLength(30);
  expect(o.access.days.at(-1)).toMatchObject({ count: 3, people: 2 });
  expect(o.factors).toEqual({ active: 2, without: 2 });
});

test("a plain member gets the counts, never who is missing a factor, the invitations or the sign-ins", async () => {
  expect(await overview(plain, f.org)).toMatchObject({ members: 2, invites: null, factors: null, noApp: null, access: null });
  expect((await plain.req("GET", `/admin/orgs/${f.org}/members?attention=no_factor`)).statusCode).toBe(403);
});

test("no org, no platform permission: everything is null; another org is a 404", async () => {
  expect(new Set(Object.values(await overview(boss)))).toEqual(new Set([null]));
  expect((await boss.req("GET", `/admin/overview?orgId=${f.other}`)).statusCode).toBe(404);
  expect((await boss.req("GET", "/admin/overview?orgId=nope")).statusCode).toBe(400);
});

test("platform staff without an org: the whole platform", async () => {
  const o = await overview(owner);
  expect(o).toMatchObject({ members: null, orgs: 3, access: { total: 5 } });
  expect(o.users).toBe(await c.services.db.user.count());
});

test("the members list filters by the same rules as the counts", async () => {
  const list = async (attention: string) => (await boss.req("GET", `/admin/orgs/${f.org}/members?attention=${attention}`)).json().total;
  // no application to give yet: nobody is "without one"
  expect((await overview(boss, f.org)).noApp).toBe(0);
  ok(await owner.req("PUT", `/admin/orgs/${f.org}/apps/${f.app}`));
  expect((await overview(boss, f.org)).noApp).toBe(2);
  expect(await list("no_app")).toBe(2);
  const m = (await c.services.orgs.getMember(f.org!, f.plain!))!;
  ok(await owner.req("PUT", `/admin/orgs/${f.org}/members/${m.id}/apps/${f.app}`, { json: { roleIds: [] } }));
  expect((await overview(boss, f.org)).noApp).toBe(1);
  expect(await list("no_app")).toBe(1);

  expect(await list("no_factor")).toBe(2);
  const totp = { userId: f.plain!, secretEnc: "x" };
  await c.services.db.totpCredential.create({ data: totp }); // not confirmed: not a factor yet
  expect(await list("no_factor")).toBe(2);
  await c.services.db.totpCredential.update({ where: { userId: f.plain! }, data: { confirmedAt: new Date() } });
  expect(await list("no_factor")).toBe(1);
  expect((await overview(boss, f.org)).factors).toEqual({ active: 2, without: 1 });
});
