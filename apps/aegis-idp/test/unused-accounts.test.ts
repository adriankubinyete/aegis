import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { Client, type Ctx, pkce, setup } from "./helpers";

// Finding the accounts nobody uses, and deleting them together.
let c: Ctx, owner: Client;
const PASS = "a-good-password-1";
const DAY = 86_400_000;
const CB = "https://unused.test/cb";
const f: Record<string, string> = {};
const ok = (r: { statusCode: number; body: string }, code = 200) => expect(r.statusCode, r.body).toBe(code);
const ago = (days: number) => new Date(Date.now() - days * DAY);
const person = async (name: string, data: { createdAt?: Date; lastSeenAt?: Date } = {}) => {
  const u = await c.services.users.create({ email: `${name}@un.test`, name });
  await c.services.credentials.setPassword(u.id, PASS);
  if (Object.keys(data).length) await c.services.db.user.update({ where: { id: u.id }, data });
  f[name] = u.id;
  return u.id;
};
const names = async (usage: string, cl = owner, more = "") => {
  const r = await cl.req("GET", `/admin/users?usage=${usage}&limit=200${more}`);
  ok(r);
  const page = r.json() as { items: { name: string }[]; total: number };
  expect(page.total).toBe(page.items.length);
  return page.items.map((u) => u.name).sort();
};

beforeAll(async () => {
  c = await setup();
  owner = await new Client(c.app).login("owner@falevox.com.br", "owner-password-123");
  f.org = (await owner.req("POST", "/admin/orgs", { json: { slug: "unorg", name: "Un" } })).json().id;
  const app = (await owner.req("POST", "/admin/apps", { json: { slug: "unapp", name: "Un", redirectUris: [CB] } })).json();
  f.client = app.clientId;
  ok(await owner.req("PUT", `/admin/orgs/${f.org}/apps/${app.id}`));
  await person("loose"); // in no organization
  await person("idle", { createdAt: ago(200), lastSeenAt: ago(100) });
  await person("never", { createdAt: ago(200) });
  await person("fresh", { createdAt: ago(10) }); // never signed in, but new
  await person("boss");
  await person("user", { createdAt: ago(200), lastSeenAt: ago(100) });
  for (const n of ["idle", "never", "fresh"]) await c.services.orgs.addMember(f.org!, f[n]!, "MEMBER");
  await c.services.orgs.addMember(f.org!, f.boss!, "OWNER");
  const m = await c.services.orgs.addMember(f.org!, f.user!, "MEMBER");
  ok(await owner.req("PUT", `/admin/orgs/${f.org}/members/${m.id}/apps/${app.id}`, { json: { roleIds: [] } }));
  // a platform member who has not come for long, and a service account: never left over
  const platform = (await owner.req("GET", "/admin/orgs?kind=PLATFORM")).json().items[0].id;
  await c.services.orgs.addMember(platform, await person("staff", { createdAt: ago(300), lastSeenAt: ago(300) }), "MEMBER");
  await c.services.users.create({ email: "svc@un.test", name: "svc", kind: "SERVICE" });
});
afterAll(() => c.app.close());

describe("finding them", () => {
  test("no organization, no application, unused; never staff, managers or service accounts where they do not belong", async () => {
    expect(await names("no_org")).toEqual(["loose"]);
    expect(await names("no_app")).toEqual(["fresh", "idle", "loose", "never"]);
    expect(await names("unused")).toEqual(["idle", "never", "user"]);
    expect(await names("unused", owner, "&q=idle")).toEqual(["idle"]);
    expect((await owner.req("GET", "/admin/overview")).json().noOrg).toBe(1);
    expect((await owner.req("GET", `/admin/overview?orgId=${f.org}`)).json().noOrg).toBeNull();
  });
  test("an org owner can neither ask nor see when their people last came", async () => {
    const boss = await new Client(c.app).login("boss@un.test", PASS);
    ok(await boss.req("GET", `/admin/users?orgId=${f.org}&usage=unused`), 403);
    const r = await boss.req("GET", `/admin/users?orgId=${f.org}`);
    ok(r);
    for (const u of r.json().items) expect(u.lastSeenAt).toBeNull();
  });
  test("a sign-in counts as use, and so does an application renewing its tokens", async () => {
    const b = await new Client(c.app).login("user@un.test", PASS);
    expect(await names("unused")).toEqual(["idle", "never"]);
    const p = pkce();
    const q = new URLSearchParams({
      client_id: f.client!,
      redirect_uri: CB,
      response_type: "code",
      scope: "openid offline_access",
      state: "s",
      code_challenge: p.challenge,
      code_challenge_method: "S256",
    });
    const code = new URL(String((await b.req("GET", `/authorize?${q}`)).headers.location)).searchParams.get("code")!;
    const form = { client_id: f.client! };
    const t = await b.req("POST", "/token", {
      form: { ...form, grant_type: "authorization_code", code, redirect_uri: CB, code_verifier: p.verifier },
    });
    ok(t);
    await c.services.db.user.update({ where: { id: f.user }, data: { lastSeenAt: ago(100) } });
    expect(await names("unused")).toContain("user");
    ok(await b.req("POST", "/token", { form: { ...form, grant_type: "refresh_token", refresh_token: t.json().refresh_token } }));
    expect(await names("unused")).not.toContain("user");
  });
});

describe("deleting them together", () => {
  test("each by the same rules: what is refused says why and does not stop the rest", async () => {
    const me = (await owner.req("GET", "/admin/session")).json().userId;
    const ids = [f.loose, f.boss, me, f.idle, f.idle];
    const r = await owner.req("POST", "/admin/users/delete", { json: { userIds: ids } });
    ok(r);
    expect(r.json().deleted).toEqual([f.loose, f.idle]);
    expect(r.json().refused.map((x: { id: string; status: number }) => [x.id, x.status])).toEqual([
      [f.boss, 409],
      [me, 409],
    ]);
    const audit = (await owner.req("GET", "/admin/audit?action=user.delete")).json().items;
    expect(audit.map((e: { targetId: string }) => e.targetId).sort()).toEqual([f.loose, f.idle].sort());
  });
  test("of two owners of an organization, the second is refused", async () => {
    await c.services.orgs.addMember(f.org!, await person("boss2"), "OWNER");
    const r = (await owner.req("POST", "/admin/users/delete", { json: { userIds: [f.boss, f.boss2] } })).json();
    expect(r.deleted).toEqual([f.boss]);
    expect(r.refused).toHaveLength(1);
  });
  test("bounded, and only for who may delete", async () => {
    ok(await owner.req("POST", "/admin/users/delete", { json: { userIds: [] } }), 400);
    const many = Array.from({ length: 101 }, () => crypto.randomUUID());
    ok(await owner.req("POST", "/admin/users/delete", { json: { userIds: many } }), 400);
    const plain = await new Client(c.app).login("never@un.test", PASS);
    ok(await plain.req("POST", "/admin/users/delete", { json: { userIds: [f.fresh] } }), 403);
  });
});
