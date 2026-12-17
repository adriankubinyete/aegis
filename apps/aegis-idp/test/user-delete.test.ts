import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { Client, type Ctx, setup } from "./helpers";

let c: Ctx, owner: Client;
const PASS = "a-good-password-1";
const ok = (r: { statusCode: number; body: string }, code = 200) => expect(r.statusCode, r.body).toBe(code);
const person = async (email: string) => {
  const u = await c.services.users.create({ email, name: "Person" });
  await c.services.credentials.setPassword(u.id, PASS);
  return u;
};
const org = async (slug: string) => (await owner.req("POST", "/admin/orgs", { json: { slug, name: slug } })).json().id as string;
const platform = async () => (await owner.req("GET", "/admin/orgs?kind=PLATFORM")).json().items[0].id as string;

beforeAll(async () => {
  c = await setup();
  owner = await new Client(c.app).login("owner@falevox.com.br", "owner-password-123");
});
afterAll(async () => {
  await c.app.close();
});

describe("deleting a user", () => {
  test("the account and all it had go; the session ends; the org stays; it is audited; the email is free again", async () => {
    const id = await org("stayorg");
    const u = await person("gone@del.test");
    await c.services.orgs.addMember(id, u.id, "MEMBER");
    const b = await new Client(c.app).login("gone@del.test", PASS);
    ok(await b.req("GET", "/admin/session"));

    ok(await owner.req("DELETE", `/admin/users/${u.id}`));
    ok(await b.req("GET", "/admin/session"), 401);
    ok(await owner.req("GET", `/admin/users/${u.id}/overview`), 404);
    ok(await owner.req("DELETE", `/admin/users/${u.id}`), 404);
    ok(await owner.req("GET", `/admin/orgs/${id}`));
    const { db } = c.services;
    for (const n of [
      db.orgMember.count({ where: { userId: u.id } }),
      db.session.count({ where: { userId: u.id } }),
      db.passwordCredential.count({ where: { userId: u.id } }),
      db.refreshFamily.count({ where: { userId: u.id, revokedAt: null } }),
    ])
      expect(await n).toBe(0);
    const ev = (await owner.req("GET", "/admin/audit?action=user.delete")).json().items[0];
    expect(ev).toMatchObject({ targetId: u.id, metadata: { email: "gone@del.test", name: "Person" } });
    expect((await person("gone@del.test")).id).not.toBe(u.id);
  });

  test("an open invitation to that email cannot bring the account back", async () => {
    const id = await org("inviteorg");
    const u = await person("inv@del.test");
    ok(await owner.req("POST", `/admin/orgs/${id}/invitations`, { json: { email: "inv@del.test", orgRole: "MEMBER" } }), 201);
    ok(await owner.req("DELETE", `/admin/users/${u.id}`));
    expect(await c.services.db.invitation.count({ where: { email: "inv@del.test", acceptedAt: null, revokedAt: null } })).toBe(0);
  });

  test("a deleted platform admin backs no invitation, even with the role cached", async () => {
    const u = await person("staff@del.test");
    await c.services.orgs.addMember(await platform(), u.id, "ADMIN");
    const { link } = await c.services.invitations.create(u.id, await org("backedorg"), {
      email: "friend@del.test",
      orgRole: "MEMBER",
      roleIds: [],
    });
    expect((await c.services.invitations.preview(link.token, null)).email).toBe("friend@del.test");
    expect(await c.services.orgs.isStaff(u.id)).toBe(true); // cached now
    ok(await owner.req("DELETE", `/admin/users/${u.id}`));
    expect(await c.services.orgs.isStaff(u.id)).toBe(false);
    await expect(c.services.invitations.preview(link.token, null)).rejects.toThrow(/invalid, expired/);
  });

  test("the only owner of an org is refused, suspended or not, until there is another", async () => {
    const id = await org("ownedorg");
    const u = await person("boss@del.test");
    await c.services.orgs.addMember(id, u.id, "OWNER");
    ok(await owner.req("DELETE", `/admin/users/${u.id}`), 409);
    ok(await owner.req("POST", `/admin/users/${u.id}/suspend`));
    ok(await owner.req("DELETE", `/admin/users/${u.id}`), 409);
    await c.services.orgs.addMember(id, (await person("boss2@del.test")).id, "OWNER");
    ok(await owner.req("DELETE", `/admin/users/${u.id}`));
  });

  test("not yourself, not without the power, and an admin cannot delete staff", async () => {
    const me = (await owner.req("GET", "/admin/session")).json().userId;
    ok(await owner.req("DELETE", `/admin/users/${me}`), 409);
    const a = await person("admin@del.test");
    await c.services.orgs.addMember(await platform(), a.id, "ADMIN");
    const admin = await new Client(c.app).login("admin@del.test", PASS);
    ok(await admin.req("DELETE", `/admin/users/${me}`), 403);
    const v = await person("victim@del.test");
    const id = await org("plainorg");
    await c.services.orgs.addMember(id, v.id, "MEMBER");
    const boss = await person("client@del.test");
    await c.services.orgs.addMember(id, boss.id, "OWNER");
    const client = await new Client(c.app).login("client@del.test", PASS);
    ok(await client.req("DELETE", `/admin/users/${v.id}`), 403);
    ok(await admin.req("DELETE", `/admin/users/${v.id}`));
  });
});
