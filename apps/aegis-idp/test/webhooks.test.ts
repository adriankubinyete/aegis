import { afterAll, beforeAll, beforeEach, describe, expect, test } from "bun:test";
import { verifyWebhook } from "../../../packages/sdk/src/webhook";
import { Client, type Ctx, setup } from "./helpers";

// An application hears, signed, when access to it changes: suspended, removed, roles, the org, a reset password.
let c: Ctx, owner: Client;
type Hit = { body: string; headers: Headers; at: number };
type Event = { type: string; timestamp: string; data: Record<string, unknown> };
const hits: Hit[] = [];
let answer = 200;
let during: (() => Promise<void>) | null = null;
const server: ReturnType<typeof Bun.serve> = Bun.serve({
  port: 0,
  async fetch(req): Promise<Response> {
    hits.push({ body: await req.text(), headers: req.headers, at: Date.now() });
    const status = answer;
    const d = during;
    during = null;
    await d?.();
    return status === 302 ? Response.redirect(`http://localhost:${server.port}/other`) : new Response("secret answer", { status });
  },
});
const ok = (r: { statusCode: number; body: string }, code = 200) => expect(r.statusCode, r.body).toBe(code);
const PASS = "a-good-password-1";
const f = { app: "", other: "", org: "", user: "", member: "", secret: "", agent: "", boss: "" };
const flush = () => c.services.webhooks.flush();
const sent = async () => {
  await flush();
  return hits.splice(0).map((h) => JSON.parse(h.body) as Event);
};
const about = (es: Event[], type: string) => es.filter((e) => e.type === type).map((e) => e.data);
const due = () => c.services.db.webhookDelivery.updateMany({ where: { deliveredAt: null }, data: { nextAt: new Date(0) } });
const url = () => `http://localhost:${server.port}/hook`;

beforeAll(async () => {
  c = await setup();
  owner = await new Client(c.app).login("owner@falevox.com.br", "owner-password-123");
  const app = async (slug: string) =>
    (await owner.req("POST", "/admin/apps", { json: { slug, name: slug, redirectUris: ["http://localhost/cb"] } })).json().id;
  f.app = await app("hookapp");
  f.other = await app("quietapp");
  f.org = (await owner.req("POST", "/admin/orgs", { json: { slug: "hookorg", name: "Hook Org" } })).json().id;
  for (const a of [f.app, f.other]) ok(await owner.req("PUT", `/admin/orgs/${f.org}/apps/${a}`));
  const role = async (name: string) => (await owner.req("POST", `/admin/apps/${f.app}/roles`, { json: { name } })).json().id;
  f.agent = await role("agent");
  f.boss = await role("boss");
  const u = await c.services.users.create({ email: "p@hook.test", name: "Person" });
  await c.services.credentials.setPassword(u.id, PASS);
  f.user = u.id;
  f.member = (await c.services.orgs.addMember(f.org, u.id, "MEMBER")).id;
  ok(await owner.req("PUT", `/admin/orgs/${f.org}/members/${f.member}/apps/${f.app}`, { json: { roleIds: [f.agent] } }));
  expect(await c.services.db.webhookDelivery.count()).toBe(0); // no endpoint, nothing queued
  const r = await owner.req("PUT", `/admin/apps/${f.app}/webhook`, { json: { url: url() } });
  ok(r);
  f.secret = r.json().secret;
});
beforeEach(async () => {
  answer = 200;
  await flush();
  hits.length = 0;
});
afterAll(async () => {
  server.stop(true);
  await c.app.close();
});

const access = (roleIds: string[]) => owner.req("PUT", `/admin/orgs/${f.org}/members/${f.member}/apps/${f.app}`, { json: { roleIds } });
const on = { access: true, roles: ["agent"] };

describe("what is told", () => {
  test("a deleted account: no access, and gone for good; only to the applications the person could use", async () => {
    const u = await c.services.users.create({ email: "bye@hook.test", name: "Bye" });
    const m = await c.services.orgs.addMember(f.org, u.id, "MEMBER");
    ok(await owner.req("DELETE", `/admin/users/${(await c.services.users.create({ email: "none@hook.test", name: "N" })).id}`));
    expect(await sent()).toEqual([]);
    ok(await owner.req("PUT", `/admin/orgs/${f.org}/members/${m.id}/apps/${f.app}`, { json: { roleIds: [f.agent] } }));
    await sent();
    ok(await owner.req("DELETE", `/admin/users/${u.id}`));
    const es = await sent();
    expect(about(es, "user.deleted")).toEqual([{ user_id: u.id }]);
    expect(about(es, "member.updated")).toEqual([{ org_id: f.org, user_id: u.id, access: false, reason: "inactive", roles: [] }]);
    expect(es).toHaveLength(2);
  });
  test("a suspended account, then active again", async () => {
    ok(await owner.req("POST", `/admin/users/${f.user}/suspend`));
    expect(about(await sent(), "member.updated")).toEqual([
      { org_id: f.org, user_id: f.user, access: false, reason: "inactive", roles: [] },
    ]);
    ok(await owner.req("POST", `/admin/users/${f.user}/unsuspend`));
    expect(about(await sent(), "member.updated")).toEqual([{ org_id: f.org, user_id: f.user, ...on }]);
  });
  test("only the use of this app taken away: not_authorized, until the account itself is suspended", async () => {
    const path = `/admin/orgs/${f.org}/members/${f.member}/apps/${f.app}`;
    const none = { org_id: f.org, user_id: f.user, access: false, roles: [] };
    ok(await owner.req("DELETE", path));
    expect(about(await sent(), "member.updated")).toEqual([{ ...none, reason: "not_authorized" }]);
    ok(await access([f.agent]));
    expect(about(await sent(), "member.updated")).toEqual([{ org_id: f.org, user_id: f.user, ...on }]); // no reason with access
    // it says what is true when it is sent: taken away and then suspended is one event, inactive
    ok(await owner.req("DELETE", path));
    ok(await owner.req("POST", `/admin/users/${f.user}/suspend`));
    expect(about(await sent(), "member.updated")).toEqual([{ ...none, reason: "inactive" }]);
    ok(await owner.req("POST", `/admin/users/${f.user}/unsuspend`));
    ok(await access([f.agent]));
    await sent();
  });
  test("a membership suspended", async () => {
    ok(await owner.req("POST", `/admin/orgs/${f.org}/members/${f.member}/suspend`));
    expect(about(await sent(), "member.updated")[0]).toMatchObject({ user_id: f.user, access: false, reason: "inactive" });
    ok(await owner.req("POST", `/admin/orgs/${f.org}/members/${f.member}/unsuspend`));
    expect(about(await sent(), "member.updated")[0]).toMatchObject(on);
  });
  test("roles: changed, renamed, deleted; a burst is one event with the final state", async () => {
    for (const r of [[f.boss], [], [f.agent, f.boss]]) ok(await access(r));
    expect(about(await sent(), "member.updated")).toEqual([{ org_id: f.org, user_id: f.user, access: true, roles: ["agent", "boss"] }]);
    ok(await owner.req("PATCH", `/admin/roles/${f.boss}`, { json: { name: "chief" } }));
    expect(about(await sent(), "member.updated")[0]).toMatchObject({ roles: ["agent", "chief"] });
    ok(await owner.req("DELETE", `/admin/roles/${f.boss}`));
    expect(about(await sent(), "member.updated")[0]).toMatchObject({ roles: ["agent"] });
    ok(await access([f.agent]));
    expect(await sent()).toEqual([]); // nothing changed
  });
  test("the org: renamed, suspended, the app taken away", async () => {
    ok(await owner.req("PATCH", `/admin/orgs/${f.org}`, { json: { name: "Renamed" } }));
    expect(about(await sent(), "org.updated")).toEqual([{ org_id: f.org, name: "Renamed", access: true }]);
    ok(await owner.req("POST", `/admin/orgs/${f.org}/suspend`));
    expect(about(await sent(), "org.updated")[0]).toMatchObject({ access: false, reason: "inactive" });
    ok(await owner.req("POST", `/admin/orgs/${f.org}/unsuspend`));
    await sent();
    ok(await owner.req("DELETE", `/admin/orgs/${f.org}/apps/${f.app}`));
    const es = await sent();
    expect(es.map((e) => e.type)).toEqual(["org.updated"]); // one event, not one per person
    expect(es[0]!.data).toMatchObject({ org_id: f.org, access: false, reason: "not_authorized" });
    ok(await owner.req("PUT", `/admin/orgs/${f.org}/apps/${f.app}`));
    ok(await access([f.agent]));
    await sent();
  });
  test("a removed member, and a deleted org", async () => {
    const org = (await owner.req("POST", "/admin/orgs", { json: { slug: "hookgone", name: "Gone" } })).json().id;
    ok(await owner.req("PUT", `/admin/orgs/${org}/apps/${f.app}`));
    const m = (await c.services.orgs.addMember(org, f.user, "MEMBER")).id;
    ok(await owner.req("PUT", `/admin/orgs/${org}/members/${m}/apps/${f.app}`, { json: { roleIds: [f.agent] } }));
    await sent();
    ok(await owner.req("DELETE", `/admin/orgs/${org}/members/${m}`));
    expect(await sent()).toMatchObject([
      { type: "member.updated", data: { org_id: org, user_id: f.user, access: false, reason: "inactive", roles: [] } },
    ]);
    ok(await owner.req("DELETE", `/admin/orgs/${org}`));
    expect(await sent()).toMatchObject([{ type: "org.updated", data: { org_id: org, name: null, access: false, reason: "inactive" } }]);
  });
  test("a reset password or factors: the app should end the sessions", async () => {
    const l = (await owner.req("POST", `/admin/users/${f.user}/password-link`, { json: { delivery: "link" } })).json().link;
    ok(await new Client(c.app).req("POST", "/password/redeem", { json: { token: l.split("#")[1], password: PASS } }));
    const e = (await sent()) as Event[];
    expect(e).toMatchObject([{ type: "user.signed_out", data: { user_id: f.user } }]);
    // someone who signs in right after is not what it is about
    const now = Math.floor(Date.now() / 1000);
    expect(e[0]!.data.before as number).toBeLessThanOrEqual(now);
    expect(e[0]!.data.before as number).toBeGreaterThan(now - 5);
    ok(await owner.req("POST", `/admin/users/${f.user}/reset-factors`));
    answer = 500;
    await flush();
    const first = about(
      hits.splice(0).map((h) => JSON.parse(h.body)),
      "user.signed_out",
    )[0]!.before;
    answer = 200;
    await c.services.db.webhookDelivery.updateMany({ where: { deliveredAt: null }, data: { failedAt: new Date() } });
    await Bun.sleep(1100);
    ok(await owner.req("POST", `/admin/apps/${f.app}/webhook/retry`));
    expect(about(await sent(), "user.signed_out")).toEqual([{ user_id: f.user, before: first }]); // sent again later, the same moment
  });
  test("nothing about another app, and nothing personal", async () => {
    const role = (await owner.req("POST", `/admin/apps/${f.other}/roles`, { json: { name: "x" } })).json().id;
    ok(await owner.req("PUT", `/admin/orgs/${f.org}/members/${f.member}/apps/${f.other}`, { json: { roleIds: [role] } }));
    expect(await sent()).toEqual([]);
    ok(await owner.req("POST", `/admin/users/${f.user}/suspend`));
    await flush();
    expect(hits.map((h) => h.body).join()).not.toContain("hook.test");
    ok(await owner.req("POST", `/admin/users/${f.user}/unsuspend`));
  });
});

const touch = async () => ok(await owner.req("PATCH", `/admin/orgs/${f.org}`, { json: { name: `N${Math.random()}` } }));

describe("delivery", () => {
  test("signed: the SDK accepts it; a changed body, another secret or an old one is refused", async () => {
    await touch();
    await flush();
    const h = hits[0]!;
    const e = verifyWebhook(f.secret, h.headers, h.body);
    expect(e.type).toBe("org.updated");
    expect(() => verifyWebhook(f.secret, h.headers, h.body.replace("true", "false"))).toThrow();
    expect(() => verifyWebhook(`whsec_${Buffer.from("x".repeat(24)).toString("base64")}`, h.headers, h.body)).toThrow();
    expect(() => verifyWebhook(f.secret, h.headers, h.body, { now: Date.now() + 10 * 60_000 })).toThrow();
  });
  test("a failure is tried again with the same id, later; a new change sends at once with a new id", async () => {
    answer = 500;
    await touch();
    await flush();
    await flush(); // not due yet
    expect(hits).toHaveLength(1);
    await due();
    await flush();
    expect(hits[1]!.headers.get("webhook-id")).toBe(hits[0]!.headers.get("webhook-id"));
    answer = 200;
    await touch();
    await flush();
    expect(hits).toHaveLength(3);
    expect(hits[2]!.headers.get("webhook-id")).not.toBe(hits[0]!.headers.get("webhook-id"));
    await due();
    await flush();
    expect(hits).toHaveLength(3);
  });
  test("a change while the event is on its way is not lost, also when that call fails", async () => {
    for (const status of [200, 500]) {
      hits.length = 0;
      answer = status;
      during = async () => {
        ok(await owner.req("PATCH", `/admin/orgs/${f.org}`, { json: { name: `Late ${status}` } }));
        answer = 200;
      };
      await touch();
      await flush();
      await flush();
      expect(JSON.parse(hits.at(-1)!.body).data.name).toBe(`Late ${status}`);
    }
  });
  test("gives up after the last try; staff send the failed ones again", async () => {
    answer = 500;
    await touch();
    for (let i = 0; i < 12; i++) {
      await due();
      await flush();
    }
    const n = hits.length;
    expect(n).toBeLessThan(12);
    const w = (await owner.req("GET", `/admin/apps/${f.app}/webhook`)).json();
    expect(w).toMatchObject({ url: url(), pending: 0, failed: 1 });
    expect(w.recent[0]).toMatchObject({ type: "org.updated", state: "failed", last_status: 500 });
    expect(JSON.stringify(w)).not.toContain("secret answer");
    expect(JSON.stringify(w)).not.toContain(f.secret);
    answer = 200;
    ok(await owner.req("POST", `/admin/apps/${f.app}/webhook/retry`));
    await flush();
    expect(hits).toHaveLength(n + 1);
  });
  test("a redirect is a failure, never followed", async () => {
    answer = 302;
    await touch();
    await flush();
    expect(hits).toHaveLength(1);
    answer = 200;
    await due();
  });
  test("two workers never send the same event twice", async () => {
    await touch();
    await Promise.all([flush(), flush(), flush()]);
    expect(hits).toHaveLength(1);
  });
  test("a suspended app gets nothing until it is active again", async () => {
    ok(await owner.req("POST", `/admin/apps/${f.app}/suspend`));
    await touch();
    expect(await sent()).toEqual([]);
    ok(await owner.req("POST", `/admin/apps/${f.app}/unsuspend`));
    expect(await sent()).toHaveLength(1);
  });
});

describe("the endpoint", () => {
  test("rotation: the old secret keeps working for a day", async () => {
    const r = await owner.req("POST", `/admin/apps/${f.app}/webhook/secret`);
    ok(r);
    await touch();
    await flush();
    const h = hits[0]!;
    verifyWebhook(f.secret, h.headers, h.body);
    verifyWebhook(r.json().secret, h.headers, h.body);
    await c.services.db.webhookEndpoint.updateMany({ data: { previousUntil: new Date(0) } });
    hits.length = 0;
    await touch();
    await flush();
    expect(() => verifyWebhook(f.secret, hits[0]!.headers, hits[0]!.body)).toThrow();
    f.secret = r.json().secret;
  });
  test("a new address keeps the secret and shows none; the test call reports the answer", async () => {
    const r = await owner.req("PUT", `/admin/apps/${f.app}/webhook`, { json: { url: `${url()}?x=1` } });
    expect(r.json().secret).toBeNull();
    expect((await owner.req("POST", `/admin/apps/${f.app}/webhook/test`)).json()).toEqual({ ok: true, status: 200, error: null });
    expect(JSON.parse(hits[0]!.body).type).toBe("ping");
    answer = 404;
    expect((await owner.req("POST", `/admin/apps/${f.app}/webhook/test`)).json()).toMatchObject({ ok: false, status: 404 });
  });
  test("bad addresses, the Aegis app and people without the permission are refused", async () => {
    for (const bad of ["ftp://x.test/a", "not a url", "http://user:pw@x.test/", `https://x.test/${"a".repeat(2000)}`])
      ok(await owner.req("PUT", `/admin/apps/${f.app}/webhook`, { json: { url: bad } }), 400);
    const aegis = (await c.services.db.application.findFirstOrThrow({ where: { system: true } })).id;
    ok(await owner.req("PUT", `/admin/apps/${aegis}/webhook`, { json: { url: url() } }), 409);
    const person = await new Client(c.app).login("p@hook.test", PASS);
    ok(await person.req("GET", `/admin/apps/${f.app}/webhook`), 403);
  });
  test("removed: nothing is queued or sent any more", async () => {
    await touch();
    ok(await owner.req("DELETE", `/admin/apps/${f.app}/webhook`), 204);
    await touch();
    expect(await sent()).toEqual([]);
    expect(await c.services.db.webhookDelivery.count()).toBe(0);
    expect((await owner.req("GET", `/admin/apps/${f.app}/webhook`)).json().url).toBeNull();
  });
});

test("production: https only, and never loopback or link-local", async () => {
  const { checkTarget } = await import("../src/webhooks/target");
  for (const bad of [
    "http://example.com/",
    "https://127.0.0.1/",
    "https://localhost/",
    "https://169.254.169.254/latest",
    "https://[::1]/",
    "https://[::ffff:169.254.169.254]/",
  ])
    expect(await checkTarget(bad, true), bad).not.toBeNull();
  expect(await checkTarget("https://93.184.216.34/", true)).toBeNull();
  expect(await checkTarget("http://localhost:3000/", false)).toBeNull();
});
