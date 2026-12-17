import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { Client, type Ctx, setup } from "./helpers";

// Nobody gives away an Aegis power they do not hold themselves (roles, exceptions, invitations), and only someone
// with permissions:manage edits the Aegis roles.
let c: Ctx, owner: Client, admin: Client, boss: Client;
const OWNER = ["owner@falevox.com.br", "owner-password-123"] as const;
const ok = (r: { statusCode: number; body: string }, code = 200) => expect(r.statusCode, r.body).toBe(code);
const f = { org: "", aegis: "", auditor: "", inviter: "", target: "", targetMember: "", adminMember: "", audit: "", invite: "", other: "" };

const login = async (email: string, role: "OWNER" | "ADMIN" | "MEMBER") => {
  const u = await c.services.users.create({ email, name: email });
  await c.services.credentials.setPassword(u.id, "escalation-pass-1");
  const m = await c.services.orgs.addMember(f.org, u.id, role);
  return { client: await new Client(c.app).login(email, "escalation-pass-1"), member: m.id };
};

beforeAll(async () => {
  c = await setup();
  owner = await new Client(c.app).login(...OWNER);
  f.org = (await owner.req("POST", "/admin/orgs", { json: { slug: "escorg", name: "Esc" } })).json().id;
  f.aegis = (await c.services.db.application.findFirstOrThrow({ where: { system: true } })).id;
  const perms = (await owner.req("GET", `/admin/apps/${f.aegis}/permissions`)).json() as { id: string; key: string }[];
  const pid = (k: string) => perms.find((p) => p.key === `aegis:${k}`)!.id;
  f.audit = pid("audit:read");
  f.invite = pid("members:invite");
  // two delegable Aegis roles: one beyond an org ADMIN's powers, one within them
  f.auditor = (await owner.req("POST", `/admin/apps/${f.aegis}/roles`, { json: { name: "esc-auditor", delegable: true } })).json().id;
  f.inviter = (await owner.req("POST", `/admin/apps/${f.aegis}/roles`, { json: { name: "esc-inviter", delegable: true } })).json().id;
  ok(
    await owner.req("PUT", `/admin/apps/${f.aegis}/role-permissions`, {
      json: {
        roles: [
          { roleId: f.auditor, permissionIds: [f.audit] },
          { roleId: f.inviter, permissionIds: [f.invite] },
        ],
      },
    }),
  );
  const a = await login("admin@esc.test", "ADMIN");
  admin = a.client;
  f.adminMember = a.member;
  boss = (await login("boss@esc.test", "OWNER")).client;
  const t = await c.services.users.create({ email: "t@esc.test", name: "T" });
  f.targetMember = (await c.services.orgs.addMember(f.org, t.id, "MEMBER")).id;
  f.other = (
    await owner.req("POST", "/admin/apps", { json: { slug: "escapp", name: "Esc App", redirectUris: ["http://localhost/cb"] } })
  ).json().id;
});
afterAll(async () => {
  await c.app.close();
});

const access = (cl: Client, member: string, roleIds: string[]) =>
  cl.req("PUT", `/admin/orgs/${f.org}/members/${member}/apps/${f.aegis}`, { json: { roleIds } });

describe("no Aegis escalation", () => {
  test("an org ADMIN cannot give an Aegis role holding a power they lack, to anyone, themselves included", async () => {
    ok(await access(admin, f.targetMember, [f.auditor]), 403);
    ok(await access(admin, f.adminMember, [f.auditor]), 403);
  });
  test("an org ADMIN can give an Aegis role whose powers they all hold", async () => {
    ok(await access(admin, f.targetMember, [f.inviter]));
  });
  test("an org OWNER holds every org power, so they can give the auditor role", async () => {
    ok(await access(boss, f.targetMember, [f.auditor]));
  });
  test("an Aegis exception needs the power it grants", async () => {
    // give ADMINs the right to grant exceptions, then try to grant a power they lack
    const adminRole = await c.services.db.role.findFirstOrThrow({ where: { applicationId: f.aegis, systemKey: "ADMIN" } });
    const grants = await c.services.db.permission.findFirstOrThrow({
      where: { applicationId: f.aegis, resource: "access.grants", action: "manage" },
    });
    await c.services.db.rolePermission.create({ data: { roleId: adminRole.id, permissionId: grants.id, applicationId: f.aegis } });
    const url = `/admin/orgs/${f.org}/members/${f.targetMember}/apps/${f.aegis}/permissions`;
    ok(await admin.req("PUT", url, { json: { permissionIds: [f.audit] } }), 403);
    ok(await admin.req("PUT", url, { json: { permissionIds: [f.invite] } }));
    await c.services.db.rolePermission.delete({ where: { roleId_permissionId: { roleId: adminRole.id, permissionId: grants.id } } });
  });
  test("an invitation cannot carry an Aegis role beyond the inviter's powers", async () => {
    ok(
      await admin.req("POST", `/admin/orgs/${f.org}/invitations`, {
        json: { email: "x1@esc.test", orgRole: "MEMBER", roleIds: [f.auditor] },
      }),
      403,
    );
    ok(
      await admin.req("POST", `/admin/orgs/${f.org}/invitations`, {
        json: { email: "x2@esc.test", orgRole: "MEMBER", roleIds: [f.inviter] },
      }),
      201,
    );
  });
  test("editing the Aegis roles needs permissions:manage; other apps' roles only catalog:manage", async () => {
    // a staff member whose Equipe role lost permissions:manage
    const staffRole = await c.services.db.role.findFirstOrThrow({ where: { applicationId: f.aegis, systemKey: "STAFF" } });
    const pm = await c.services.db.permission.findFirstOrThrow({
      where: { applicationId: f.aegis, resource: "permissions", action: "manage" },
    });
    await c.services.db.rolePermission.delete({ where: { roleId_permissionId: { roleId: staffRole.id, permissionId: pm.id } } });
    const u = await c.services.users.create({ email: "staff@esc.test", name: "Staff" });
    await c.services.credentials.setPassword(u.id, "escalation-pass-1");
    const platform = await c.services.db.organization.findFirstOrThrow({ where: { kind: "PLATFORM" } });
    await c.services.orgs.addMember(platform.id, u.id, "ADMIN");
    const staff = await new Client(c.app).login("staff@esc.test", "escalation-pass-1");
    ok(await staff.req("POST", `/admin/apps/${f.aegis}/roles`, { json: { name: "sneaky" } }), 403);
    ok(
      await staff.req("PUT", `/admin/apps/${f.aegis}/role-permissions`, {
        json: { roles: [{ roleId: f.inviter, permissionIds: [f.audit] }] },
      }),
      403,
    );
    ok(await staff.req("POST", `/admin/apps/${f.other}/roles`, { json: { name: "fine" } }), 201);
    await c.services.db.rolePermission.create({ data: { roleId: staffRole.id, permissionId: pm.id, applicationId: f.aegis } });
  });
});
