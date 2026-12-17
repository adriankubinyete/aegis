import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { ALL_PERMISSIONS, SYSTEM_ROLES } from "../src/authorization/aegis-catalog";
import { Client, type Ctx, setup } from "./helpers";

let c: Ctx, owner: Client;
const OWNER = ["owner@falevox.com.br", "owner-password-123"] as const;
const ok = (r: { statusCode: number; body: string }, code = 200) => expect(r.statusCode, r.body).toBe(code);
const f = { acme: "", globex: "", platform: "", aegis: "", root: "", boss: "", staff: "", auditor: "", pm: "", plain: "" };
const scope = (u: string, org: string | null) => c.services.aegisPerms.scope(u, org);
const user = async (email: string) => (await c.services.users.create({ email, name: email })).id;

beforeAll(async () => {
  c = await setup();
  owner = await new Client(c.app).login(...OWNER);
  f.root = (await c.services.users.byEmail(OWNER[0]))!.id;
  f.acme = (await owner.req("POST", "/admin/orgs", { json: { slug: "scacme", name: "Acme" } })).json().id;
  f.globex = (await owner.req("POST", "/admin/orgs", { json: { slug: "scglobex", name: "Globex" } })).json().id;
  f.platform = (await c.services.db.organization.findFirstOrThrow({ where: { kind: "PLATFORM" } })).id;
  f.aegis = (await c.services.db.application.findFirstOrThrow({ where: { system: true } })).id;
  f.boss = await user("boss@sc.test");
  await c.services.orgs.addMember(f.acme, f.boss, "OWNER");
  f.staff = await user("staff@sc.test");
  await c.services.orgs.addMember(f.platform, f.staff, "ADMIN");
  f.pm = await user("pm@sc.test");
  await c.services.orgs.addMember(f.platform, f.pm, "MEMBER");
  f.plain = await user("plain@sc.test");
  await c.services.orgs.addMember(f.acme, f.plain, "MEMBER");
  // an "Auditor" Aegis role: audit:read (org scope) and orgs:create (platform scope, must never count through an org)
  f.auditor = (await owner.req("POST", `/admin/apps/${f.aegis}/roles`, { json: { name: "auditor" } })).json().id;
  const perms = (await owner.req("GET", `/admin/apps/${f.aegis}/permissions`)).json() as { id: string; key: string }[];
  const pid = (k: string) => perms.find((p) => p.key === `aegis:${k}`)!.id;
  ok(
    await owner.req("PUT", `/admin/apps/${f.aegis}/role-permissions`, {
      json: { roles: [{ roleId: f.auditor, permissionIds: [pid("audit:read"), pid("orgs:create")] }] },
    }),
  );
});
afterAll(async () => {
  await c.app.close();
});

const give = async (orgId: string, userId: string, roleIds: string[]) => {
  const m = (await c.services.orgs.getMember(orgId, userId))!;
  ok(await owner.req("PUT", `/admin/orgs/${orgId}/members/${m.id}/apps/${f.aegis}`, { json: { roleIds } }));
};

describe("effective Aegis permissions, from the database", () => {
  test("the seeded system roles equal the defaults in code (no drift on day one)", async () => {
    const roles = await c.services.db.role.findMany({
      where: { applicationId: f.aegis, systemKey: { not: null } },
      include: { permissions: { include: { permission: true } } },
    });
    for (const r of roles) {
      const got = r.permissions.map((x) => `${x.permission.resource}:${x.permission.action}`).sort();
      expect(got).toEqual([...SYSTEM_ROLES[r.systemKey as keyof typeof SYSTEM_ROLES].perms].sort());
    }
  });

  test("the platform owner holds everything, everywhere", async () => {
    expect((await scope(f.root, null)).size).toBe(ALL_PERMISSIONS.length);
    expect((await scope(f.root, f.acme)).size).toBe(ALL_PERMISSIONS.length);
  });

  test("an org owner: the Dono role in that org only; nothing at platform scope or in another org", async () => {
    const s = await scope(f.boss, f.acme);
    expect([...s].sort()).toEqual([...SYSTEM_ROLES.OWNER.perms].sort());
    expect((await scope(f.boss, f.globex)).size).toBe(0);
    expect((await scope(f.boss, null)).size).toBe(0);
  });

  test("platform staff: every permission in client orgs and at platform scope, only their org role inside the platform org", async () => {
    expect((await scope(f.staff, f.acme)).size).toBe(ALL_PERMISSIONS.length);
    expect((await scope(f.staff, null)).size).toBe(ALL_PERMISSIONS.length);
    const inPlatform = await scope(f.staff, f.platform);
    expect(inPlatform.has("members.roles:manage")).toBe(false); // cannot make themselves platform owner
    expect(inPlatform.has("members:manage")).toBe(true);
  });

  test("an Aegis role given in a client org counts there, for org-scope permissions only", async () => {
    await give(f.acme, f.plain, [f.auditor]);
    const s = await scope(f.plain, f.acme);
    expect(s.has("audit:read")).toBe(true);
    expect(s.has("orgs:create")).toBe(false); // platform scope through a client org: ignored
    expect((await scope(f.plain, null)).has("audit:read")).toBe(false);
    expect((await scope(f.plain, f.globex)).size).toBe(0);
  });

  test("an Aegis role inside the platform org adds nothing (only the real platform membership counts there)", async () => {
    await give(f.platform, f.pm, [f.auditor]);
    expect((await scope(f.pm, f.platform)).has("audit:read")).toBe(false);
    expect((await scope(f.pm, null)).has("orgs:create")).toBe(false);
  });

  test("the roles are read on every request: editing the Membro role changes what members hold at once", async () => {
    const membro = await c.services.db.role.findFirstOrThrow({ where: { applicationId: f.aegis, systemKey: "MEMBER" } });
    const invite = await c.services.db.permission.findFirstOrThrow({
      where: { applicationId: f.aegis, resource: "members", action: "invite" },
    });
    expect((await scope(f.plain, f.acme)).has("members:invite")).toBe(false);
    await c.services.db.rolePermission.create({ data: { roleId: membro.id, permissionId: invite.id, applicationId: f.aegis } });
    expect((await scope(f.plain, f.acme)).has("members:invite")).toBe(true);
    await c.services.db.rolePermission.deleteMany({ where: { roleId: membro.id, permissionId: invite.id } });
  });

  test("a suspended membership or a suspended org holds nothing", async () => {
    const m = (await c.services.orgs.getMember(f.acme, f.plain))!;
    await c.services.db.orgMember.update({ where: { id: m.id }, data: { status: "SUSPENDED" } });
    expect((await scope(f.plain, f.acme)).size).toBe(0);
    await c.services.db.orgMember.update({ where: { id: m.id }, data: { status: "ACTIVE" } });
    await c.services.db.organization.update({ where: { id: f.acme }, data: { status: "SUSPENDED" } });
    expect((await scope(f.boss, f.acme)).size).toBe(0);
    await c.services.db.organization.update({ where: { id: f.acme }, data: { status: "ACTIVE" } });
  });
});
