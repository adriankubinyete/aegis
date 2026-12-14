import type { ApplicationsService } from "../applications";
import { AppError, conflict, notFound, unprocessable } from "../common/errors";
import { isUniqueViolation } from "../common/guards";
import type { Db } from "../database";
import type { OrganizationsService } from "../organizations";
import type { AuthorizationService, PolicyService } from "./contract";
import type { OrgRole } from "./policy";

export const permKey = (slug: string, p: { resource: string; action: string }) => `${slug}:${p.resource}:${p.action}`;
const uniq = <T>(a: T[]) => [...new Set(a)];

export class PrismaAuthorizationService implements AuthorizationService {
  constructor(
    private db: Db,
    private d: { orgs: OrganizationsService; apps: ApplicationsService; policy: PolicyService },
  ) {}

  // ---- catalog (platform staff write; org owners/admins + staff read)
  private async staff(userId: string) {
    this.d.policy.assert(this.d.policy.manageCatalog(await this.d.orgs.platformFacts(userId)));
  }
  async assertCanReadCatalog(userId: string) {
    if (await this.d.orgs.isStaff(userId)) return;
    if ((await this.d.orgs.activeMemberships(userId)).some((m) => m.orgRole !== "MEMBER")) return;
    throw new AppError(403, "forbidden", "Forbidden");
  }

  async createRole(userId: string, appId: string, i: { name: string; delegable: boolean }) {
    await this.staff(userId);
    await this.d.apps.mustGet(appId);
    try {
      return await this.db.role.create({ data: { applicationId: appId, ...i }, include: { permissions: true } });
    } catch (e) {
      throw isUniqueViolation(e) ? conflict("Role name already exists in this application") : e;
    }
  }
  async listRoles(userId: string, appId: string) {
    await this.assertCanReadCatalog(userId);
    await this.d.apps.mustGet(appId);
    return this.db.role.findMany({ where: { applicationId: appId }, include: { permissions: true }, orderBy: { name: "asc" } });
  }
  async updateRole(userId: string, roleId: string, data: { name?: string; delegable?: boolean }) {
    await this.staff(userId);
    try {
      return await this.db.role.update({ where: { id: roleId }, data, include: { permissions: true } });
    } catch (e) {
      throw isUniqueViolation(e) ? conflict("Role name already exists in this application") : e;
    }
  }
  async deleteRole(userId: string, roleId: string) {
    await this.staff(userId);
    await this.db.role.delete({ where: { id: roleId } });
  }

  async createPermission(userId: string, appId: string, i: { resource: string; action: string }) {
    await this.staff(userId);
    const app = await this.d.apps.mustGet(appId);
    try {
      return { ...(await this.db.permission.create({ data: { applicationId: appId, ...i } })), key: permKey(app.slug, i) };
    } catch (e) {
      throw isUniqueViolation(e) ? conflict("Permission already exists") : e;
    }
  }
  async listPermissions(userId: string, appId: string) {
    await this.assertCanReadCatalog(userId);
    const app = await this.d.apps.mustGet(appId);
    return (await this.db.permission.findMany({ where: { applicationId: appId }, orderBy: [{ resource: "asc" }, { action: "asc" }] })).map(
      (p) => ({ ...p, key: permKey(app.slug, p) }),
    );
  }
  async deletePermission(userId: string, permId: string) {
    await this.staff(userId);
    await this.db.permission.delete({ where: { id: permId } });
  }

  async setRolePermission(userId: string, roleId: string, permissionId: string, on: boolean) {
    await this.staff(userId);
    const role = await this.db.role.findUnique({ where: { id: roleId } });
    if (!role) throw notFound("Role");
    if (!on) {
      await this.db.rolePermission.deleteMany({ where: { roleId, permissionId } });
      return;
    }
    const perm = await this.db.permission.findUnique({ where: { id: permissionId } });
    if (!perm) throw notFound("Permission");
    if (perm.applicationId !== role.applicationId) throw unprocessable("Permission belongs to another application");
    await this.db.rolePermission.upsert({
      where: { roleId_permissionId: { roleId, permissionId } },
      create: { roleId, permissionId, applicationId: role.applicationId },
      update: {},
    });
  }

  // ---- app access
  /** Claims for a token: roles + full permission keys of ONE app, or null when the member has no access. */
  async claimsFor(orgMemberId: string, app: { id: string; slug: string }) {
    const access = await this.db.appAccess.findUnique({
      where: { orgMemberId_applicationId: { orgMemberId, applicationId: app.id } },
      include: { roles: { include: { role: { include: { permissions: { include: { permission: true } } } } } } },
    });
    if (!access) return null;
    const roles = access.roles.map((r) => r.role);
    return {
      roles: uniq(roles.map((r) => r.name)).sort(),
      permissions: uniq(roles.flatMap((r) => r.permissions.map((rp) => permKey(app.slug, rp.permission)))).sort(),
    };
  }
  async listAccess(userId: string, orgId: string, memberId: string) {
    await this.d.orgs.assertCanRead(userId, orgId);
    await this.d.orgs.getMemberById(orgId, memberId);
    const rows = await this.db.appAccess.findMany({ where: { orgMemberId: memberId, orgId }, include: { roles: true } });
    return rows.map((a) => ({ applicationId: a.applicationId, roleIds: a.roles.map((r) => r.roleId) }));
  }

  /** Replaces the member's role set for one app. The policy is evaluated on the diff. */
  async setAccess(userId: string, orgId: string, memberId: string, appId: string, roleIds: string[]) {
    const { orgs, policy } = this.d;
    const facts = await orgs.actorFacts(userId, orgId);
    const member = await orgs.getMemberById(orgId, memberId); // 404 across tenants
    const wanted = uniq(roleIds);
    const roles = await this.db.role.findMany({ where: { id: { in: wanted } } });
    if (roles.length !== wanted.length || roles.some((r) => r.applicationId !== appId))
      throw unprocessable("Unknown role or role of another application");
    const entitled = await orgs.entitled(orgId, appId);
    const current = await this.db.appAccess.findUnique({
      where: { orgMemberId_applicationId: { orgMemberId: memberId, applicationId: appId } },
      include: { roles: { include: { role: true } } },
    });
    const have = new Map((current?.roles ?? []).map((r) => [r.roleId, r.role]));
    const changed = [...roles.filter((r) => !have.has(r.id)), ...[...have.values()].filter((r) => !wanted.includes(r.id))];
    policy.assert(
      policy.assignAppRoles(
        facts,
        { orgRole: member.orgRole as OrgRole },
        changed.map((r) => ({ delegable: r.delegable, entitled })),
      ),
    );
    // policy is evaluated even for an empty diff; an un-entitled app with no roles just can't have access
    if (!entitled) {
      return;
    }
    await this.write(orgId, memberId, appId, wanted);
  }
  async removeAccess(userId: string, orgId: string, memberId: string, appId: string) {
    await this.setAccess(userId, orgId, memberId, appId, []);
    await this.db.appAccess.deleteMany({ where: { orgMemberId: memberId, orgId, applicationId: appId } });
  }
  private async write(orgId: string, memberId: string, appId: string, roleIds: string[]) {
    await this.db.$transaction(async (tx) => {
      const a = await tx.appAccess.upsert({
        where: { orgMemberId_applicationId: { orgMemberId: memberId, applicationId: appId } },
        create: { orgMemberId: memberId, orgId, applicationId: appId },
        update: {},
      });
      await tx.appAccessRole.deleteMany({ where: { appAccessId: a.id, roleId: { notIn: roleIds } } });
      await tx.appAccessRole.createMany({
        data: roleIds.map((roleId) => ({ appAccessId: a.id, roleId, applicationId: appId })),
        skipDuplicates: true,
      });
    });
  }

  // ---- invitations
  /** Policy check for the roles an invitation would grant. Returns the role rows. */
  async checkInviteRoles(userId: string, orgId: string, invitedRole: OrgRole, roleIds: string[]) {
    const { orgs, policy } = this.d;
    const facts = await orgs.actorFacts(userId, orgId);
    const roles = await this.db.role.findMany({ where: { id: { in: uniq(roleIds) } } });
    if (roles.length !== uniq(roleIds).length) throw unprocessable("Unknown role");
    const ent = new Map<string, boolean>();
    for (const r of roles) if (!ent.has(r.applicationId)) ent.set(r.applicationId, await orgs.entitled(orgId, r.applicationId));
    policy.assert(
      policy.assignAppRoles(
        facts,
        { orgRole: invitedRole },
        roles.map((r) => ({ delegable: r.delegable, entitled: ent.get(r.applicationId)! })),
      ),
    );
    return roles;
  }
  /** Applies already-approved roles (invitation accept). Entitlement is still enforced by the DB. */
  async grantApproved(orgId: string, memberId: string, roleIds: string[]) {
    const roles = await this.db.role.findMany({ where: { id: { in: roleIds } } });
    for (const appId of uniq(roles.map((r) => r.applicationId))) {
      if (!(await this.d.orgs.entitled(orgId, appId))) continue; // entitlement removed since the invite: skip
      const mine = roles.filter((r) => r.applicationId === appId).map((r) => r.id);
      const cur = await this.db.appAccess.findUnique({
        where: { orgMemberId_applicationId: { orgMemberId: memberId, applicationId: appId } },
        include: { roles: true },
      });
      await this.write(orgId, memberId, appId, uniq([...(cur?.roles.map((r) => r.roleId) ?? []), ...mine]));
    }
  }
}
