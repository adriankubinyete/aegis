import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { Client, type Ctx, setup } from "./helpers";

// Org roles are powers too: nobody promotes themselves (or invites someone) beyond what they hold.
let c: Ctx, owner: Client;
const OWNER = ["owner@falevox.com.br", "owner-password-123"] as const;
const ok = (r: { statusCode: number; body: string }, code = 200) => expect(r.statusCode, r.body).toBe(code);
const f = { platform: "", aegis: "", org: "" };
const PASS = "orgroles-pass-1";

const person = async (email: string, org: string, role: "OWNER" | "ADMIN" | "MEMBER") => {
  const u = await c.services.users.create({ email, name: email });
  await c.services.credentials.setPassword(u.id, PASS);
  const m = await c.services.orgs.addMember(org, u.id, role);
  return { member: m.id, client: await new Client(c.app).login(email, PASS) };
};
const permId = (resource: string, action: string) =>
  c.services.db.permission.findFirstOrThrow({ where: { applicationId: f.aegis, resource, action } }).then((p) => p.id);

beforeAll(async () => {
  c = await setup();
  owner = await new Client(c.app).login(...OWNER);
  f.platform = (await c.services.db.organization.findFirstOrThrow({ where: { kind: "PLATFORM" } })).id;
  f.aegis = (await c.services.db.application.findFirstOrThrow({ where: { system: true } })).id;
  f.org = (await owner.req("POST", "/admin/orgs", { json: { slug: "orgroles", name: "Org Roles" } })).json().id;
});
afterAll(async () => {
  await c.app.close();
});

describe("inside the platform org, only a platform owner changes who is staff", () => {
  test("a staff ADMIN who edits the Administrador role still cannot make themselves (or anyone) owner", async () => {
    const staff = await person("staff@orgroles.test", f.platform, "ADMIN");
    // the edit itself is allowed (staff manage the Aegis roles), which is why the rule cannot live in data
    const adminRole = await c.services.db.role.findFirstOrThrow({ where: { applicationId: f.aegis, systemKey: "ADMIN" } });
    const current = (await c.services.db.rolePermission.findMany({ where: { roleId: adminRole.id } })).map((x) => x.permissionId);
    const roles = await permId("members.roles", "manage");
    ok(
      await staff.client.req("PUT", `/admin/apps/${f.aegis}/role-permissions`, {
        json: { roles: [{ roleId: adminRole.id, permissionIds: [...current, roles] }] },
      }),
    );
    ok(await staff.client.req("PATCH", `/admin/orgs/${f.platform}/members/${staff.member}`, { json: { orgRole: "OWNER" } }), 403);
    ok(
      await staff.client.req("POST", `/admin/orgs/${f.platform}/invitations`, { json: { email: "alt@orgroles.test", orgRole: "OWNER" } }),
      403,
    );
    const root = (await c.services.orgs.getMember(f.platform, (await c.services.users.byEmail(OWNER[0]))!.id))!;
    ok(await staff.client.req("POST", `/admin/orgs/${f.platform}/members/${root.id}/suspend`), 403);
    // put the role back
    ok(
      await owner.req("PUT", `/admin/apps/${f.aegis}/role-permissions`, {
        json: { roles: [{ roleId: adminRole.id, permissionIds: current }] },
      }),
    );
  });
  test("the platform owner still can", async () => {
    ok(
      await owner.req("POST", `/admin/orgs/${f.platform}/invitations`, { json: { email: "newstaff@orgroles.test", orgRole: "ADMIN" } }),
      201,
    );
  });
});

describe("in a client org, an org role is given only by someone holding all its powers", () => {
  test("an ADMIN given only 'change roles' cannot become owner, invite an owner, or touch an owner", async () => {
    const boss = await person("boss@orgroles.test", f.org, "OWNER");
    const boss2 = await person("boss2@orgroles.test", f.org, "OWNER");
    const admin = await person("admin@orgroles.test", f.org, "ADMIN");
    const roles = await permId("members.roles", "manage");
    ok(
      await boss.client.req("PUT", `/admin/orgs/${f.org}/members/${admin.member}/apps/${f.aegis}/permissions`, {
        json: { permissionIds: [roles] },
      }),
    );
    ok(await admin.client.req("PATCH", `/admin/orgs/${f.org}/members/${admin.member}`, { json: { orgRole: "OWNER" } }), 403);
    ok(await admin.client.req("POST", `/admin/orgs/${f.org}/invitations`, { json: { email: "o@orgroles.test", orgRole: "OWNER" } }), 403);
    ok(await admin.client.req("POST", `/admin/orgs/${f.org}/members/${boss2.member}/suspend`), 403);
    ok(await admin.client.req("PATCH", `/admin/orgs/${f.org}/members/${boss2.member}`, { json: { orgRole: "MEMBER" } }), 403);
    // within their powers: making a member an ADMIN like them
    const m = await person("m@orgroles.test", f.org, "MEMBER");
    ok(await admin.client.req("PATCH", `/admin/orgs/${f.org}/members/${m.member}`, { json: { orgRole: "ADMIN" } }));
  });
});
