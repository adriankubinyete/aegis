import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { Client, type Ctx, setup } from "./helpers";

let c: Ctx, owner: Client;
const OWNER = ["owner@falevox.com.br", "owner-password-123"] as const;
const ok = (r: { statusCode: number; body: string }, code = 200) => expect(r.statusCode, r.body).toBe(code);

beforeAll(async () => {
  c = await setup();
  owner = await new Client(c.app).login(...OWNER);
});
afterAll(async () => {
  await c.app.close();
});

describe("deleting an organization", () => {
  test("staff delete a client org: members, invitations and access go with it; the people stay; it is audited", async () => {
    const org = (await owner.req("POST", "/admin/orgs", { json: { slug: "goneorg", name: "Gone Org" } })).json();
    const u = await c.services.users.create({ email: "stays@gone.test", name: "Stays" });
    await c.services.orgs.addMember(org.id, u.id, "MEMBER");
    ok(await owner.req("POST", `/admin/orgs/${org.id}/invitations`, { json: { email: "inv@gone.test", orgRole: "MEMBER" } }), 201);

    ok(await owner.req("DELETE", `/admin/orgs/${org.id}`));
    ok(await owner.req("GET", `/admin/orgs/${org.id}`), 404);
    expect(await c.services.db.orgMember.count({ where: { orgId: org.id } })).toBe(0);
    expect(await c.services.db.invitation.count({ where: { orgId: org.id } })).toBe(0);
    expect(await c.services.users.byEmail("stays@gone.test")).toBeTruthy();
    const ev = (await owner.req("GET", "/admin/audit?action=org.delete")).json().items[0];
    expect(ev.metadata).toEqual({ slug: "goneorg", name: "Gone Org" });
    expect(ev.orgId).toBe(org.id);
  });

  test("the platform org cannot be deleted; an unknown org is a 404; a non-staff person is refused", async () => {
    const platform = (await owner.req("GET", "/admin/orgs?kind=PLATFORM")).json().items[0];
    ok(await owner.req("DELETE", `/admin/orgs/${platform.id}`), 409);
    ok(await owner.req("DELETE", "/admin/orgs/00000000-0000-4000-8000-000000000000"), 404);

    const org = (await owner.req("POST", "/admin/orgs", { json: { slug: "keptorg", name: "Kept" } })).json();
    const u = await c.services.users.create({ email: "boss@kept.test", name: "Boss" });
    await c.services.credentials.setPassword(u.id, "kept-owner-pass-1");
    await c.services.orgs.addMember(org.id, u.id, "OWNER");
    const boss = await new Client(c.app).login("boss@kept.test", "kept-owner-pass-1");
    expect((await boss.req("DELETE", `/admin/orgs/${org.id}`)).statusCode).toBe(403);
    ok(await owner.req("GET", `/admin/orgs/${org.id}`));
  });
});
