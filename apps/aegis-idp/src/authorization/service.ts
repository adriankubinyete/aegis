import type { ApplicationsService } from "../applications";
import { AppError, conflict, notFound, unprocessable } from "../common/errors";
import { isUniqueViolation } from "../common/guards";
import { appIconUrl } from "../common/images";
import type { Db } from "../database";
import type { OrganizationsService } from "../organizations";
import { AEGIS_PERMISSIONS, ALL_PERMISSIONS, parsePermission, SYSTEM_ROLES } from "./aegis-catalog";
import type { AccessChange, AuthorizationService, GrantChange, MatrixChange, PolicyService } from "./contract";
import type { OrgRole } from "./policy";

/** an app's roles and permissions are read whole (the matrix), so they are bounded here instead of paged */
export const MAX_ROLES = 200;
export const MAX_PERMISSIONS = 1000;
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
  /** editing an app's roles: the catalog right; for the Aegis app itself, also the right to manage permissions */
  private async rolesEditor(userId: string, appId: string) {
    const facts = await this.d.orgs.platformFacts(userId);
    this.d.policy.assert(this.d.policy.manageCatalog(facts));
    if ((await this.db.application.findUnique({ where: { id: appId }, select: { system: true } }))?.system)
      this.d.policy.assert(this.d.policy.manageAegisRoles(facts));
  }
  /** the org-scope Aegis permissions (`resource:action`) that these roles or permissions carry; only those take effect */
  private async aegisKeys(q: { roleIds?: string[]; permissionIds?: string[] }) {
    const perms = q.roleIds
      ? (await this.db.rolePermission.findMany({ where: { roleId: { in: q.roleIds } }, select: { permission: true } })).map(
          (x) => x.permission,
        )
      : await this.db.permission.findMany({ where: { id: { in: q.permissionIds ?? [] } } });
    return uniq(perms.map((p) => `${p.resource}:${p.action}`)).filter(
      (k) => AEGIS_PERMISSIONS[k as keyof typeof AEGIS_PERMISSIONS] === "org",
    );
  }
  private isSystemApp = async (appId: string) =>
    !!(await this.db.application.findUnique({ where: { id: appId }, select: { system: true } }))?.system;
  async assertCanReadCatalog(userId: string) {
    if (await this.d.orgs.isStaff(userId)) return;
    if ((await this.d.orgs.activeMemberships(userId)).some((m) => m.orgRole !== "MEMBER")) return;
    throw new AppError(403, "forbidden", "Forbidden");
  }

  /** A permission new to this database also joins the existing system roles meant to hold it. One that was already here
   *  is left alone: staff may have taken it away from a role. */
  private async addNewPermissions(appId: string) {
    const have = new Set((await this.db.permission.findMany({ where: { applicationId: appId } })).map((p) => `${p.resource}:${p.action}`));
    const fresh = ALL_PERMISSIONS.filter((p) => !have.has(p));
    if (!fresh.length) return;
    await this.db.$transaction(async (tx) => {
      await tx.permission.createMany({
        data: fresh.map((p) => ({ applicationId: appId, ...parsePermission(p) })),
        skipDuplicates: true,
      });
      const rows = await tx.permission.findMany({ where: { applicationId: appId } });
      const roles = await tx.role.findMany({ where: { applicationId: appId, systemKey: { not: null } } });
      await tx.rolePermission.createMany({
        data: roles.flatMap((role) => {
          const seed = SYSTEM_ROLES[role.systemKey as keyof typeof SYSTEM_ROLES]?.perms ?? [];
          return rows
            .filter((p) => fresh.some((k) => k === `${p.resource}:${p.action}` && seed.includes(k)))
            .map((p) => ({ roleId: role.id, permissionId: p.id, applicationId: appId }));
        }),
        skipDuplicates: true,
      });
    });
  }
  async ensureSystemCatalog(appId: string) {
    await this.addNewPermissions(appId);
    const perms = await this.db.permission.findMany({ where: { applicationId: appId } });
    const idOf = new Map(perms.map((p) => [`${p.resource}:${p.action}`, p.id]));
    for (const [systemKey, seed] of Object.entries(SYSTEM_ROLES)) {
      if (await this.db.role.findFirst({ where: { applicationId: appId, systemKey } })) continue;
      // a role with that name made by hand is adopted, with its permissions as they are
      const byName = await this.db.role.findFirst({ where: { applicationId: appId, name: seed.name } });
      if (byName) {
        await this.db.role.update({ where: { id: byName.id }, data: { systemKey } });
        continue;
      }
      await this.db.$transaction(async (tx) => {
        const role = await tx.role.create({ data: { applicationId: appId, name: seed.name, systemKey } });
        await tx.rolePermission.createMany({
          data: seed.perms.map((p) => ({ roleId: role.id, permissionId: idOf.get(p)!, applicationId: appId })),
        });
      });
    }
  }
  async createRole(userId: string, appId: string, i: { name: string; delegable: boolean }) {
    await this.rolesEditor(userId, appId);
    await this.d.apps.mustGet(appId);
    if ((await this.db.role.count({ where: { applicationId: appId } })) >= MAX_ROLES)
      throw conflict(`An application has at most ${MAX_ROLES} roles`);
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
    const target = await this.db.role.findUnique({ where: { id: roleId }, select: { applicationId: true } });
    if (target) await this.rolesEditor(userId, target.applicationId);
    else await this.staff(userId);
    try {
      return await this.db.role.update({ where: { id: roleId }, data, include: { permissions: true } });
    } catch (e) {
      throw isUniqueViolation(e) ? conflict("Role name already exists in this application") : e;
    }
  }
  async deleteRole(userId: string, roleId: string) {
    const role = await this.db.role.findUnique({ where: { id: roleId } });
    if (role) await this.rolesEditor(userId, role.applicationId);
    else await this.staff(userId);
    if (role?.systemKey) throw conflict("System roles cannot be deleted");
    await this.db.role.delete({ where: { id: roleId } });
    return { applicationId: role?.applicationId ?? null };
  }
  async deleteRoles(userId: string, appId: string, roleIds: string[]) {
    await this.rolesEditor(userId, appId);
    await this.d.apps.mustGet(appId);
    const roles = await this.db.role.findMany({ where: { id: { in: uniq(roleIds) }, applicationId: appId } });
    if (roles.length !== uniq(roleIds).length) throw unprocessable("Unknown role or role of another application");
    if (roles.some((x) => x.systemKey)) throw conflict("System roles cannot be deleted");
    await this.db.role.deleteMany({ where: { id: { in: roles.map((x) => x.id) } } });
    return roles.map((x) => x.name).sort();
  }

  async createPermission(userId: string, appId: string, i: { resource: string; action: string }) {
    await this.staff(userId);
    const app = await this.d.apps.mustGet(appId);
    if ((await this.db.permission.count({ where: { applicationId: appId } })) >= MAX_PERMISSIONS)
      throw conflict(`An application has at most ${MAX_PERMISSIONS} permissions`);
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
    const p = await this.db.permission.findUnique({ where: { id: permId }, include: { application: true } });
    if (p?.application.system) throw conflict("The permissions of the system app are fixed");
    await this.db.permission.delete({ where: { id: permId } });
    return { applicationId: p?.applicationId ?? null };
  }
  async deletePermissions(userId: string, appId: string, by: { permissionIds?: string[]; resource?: string }) {
    await this.staff(userId);
    const app = await this.d.apps.mustGet(appId);
    if (app.system) throw conflict("The permissions of the system app are fixed");
    const or = [
      ...(by.permissionIds ? [{ id: { in: uniq(by.permissionIds) } }] : []),
      ...(by.resource ? [{ resource: by.resource }, { resource: { startsWith: `${by.resource}.` } }] : []),
    ];
    const found = await this.db.permission.findMany({ where: { applicationId: appId, OR: or } });
    if (by.permissionIds?.some((id) => !found.some((p) => p.id === id)))
      throw unprocessable("Unknown permission or permission of another application");
    await this.db.permission.deleteMany({ where: { id: { in: found.map((p) => p.id) } } });
    return found.map((p) => permKey(app.slug, p)).sort();
  }

  async setRolePermission(userId: string, roleId: string, permissionId: string, on: boolean) {
    const role = await this.db.role.findUnique({ where: { id: roleId } });
    if (role) await this.rolesEditor(userId, role.applicationId);
    else await this.staff(userId);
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

  async setMatrix(userId: string, appId: string, roles: { roleId: string; permissionIds: string[] }[]): Promise<MatrixChange[]> {
    await this.rolesEditor(userId, appId);
    const app = await this.d.apps.mustGet(appId);
    const ids = uniq(roles.map((r) => r.roleId));
    if (ids.length !== roles.length) throw unprocessable("A role is listed twice");
    const [found, perms] = await Promise.all([
      this.db.role.findMany({ where: { id: { in: ids } }, include: { permissions: true } }),
      this.db.permission.findMany({ where: { applicationId: appId } }),
    ]);
    if (found.length !== ids.length || found.some((r) => r.applicationId !== appId))
      throw unprocessable("A role belongs to another application");
    const byId = new Map(perms.map((p) => [p.id, p]));
    const wanted = roles.map((r) => ({ roleId: r.roleId, set: uniq(r.permissionIds) }));
    if (wanted.some((w) => w.set.some((p) => !byId.has(p)))) throw unprocessable("Permission belongs to another application");
    const key = (id: string) => permKey(app.slug, byId.get(id)!);
    const changes: MatrixChange[] = [];
    for (const w of wanted) {
      const role = found.find((r) => r.id === w.roleId)!;
      const cur = role.permissions.map((p) => p.permissionId);
      const added = w.set.filter((p) => !cur.includes(p)).sort();
      const removed = cur.filter((p) => !w.set.includes(p)).sort();
      if (added.length || removed.length)
        changes.push({ roleId: role.id, role: role.name, added, removed, addedKeys: added.map(key), removedKeys: removed.map(key) });
    }
    if (!changes.length) return [];
    await this.db.$transaction(async (tx) => {
      for (const ch of changes) {
        if (ch.removed.length) await tx.rolePermission.deleteMany({ where: { roleId: ch.roleId, permissionId: { in: ch.removed } } });
        if (ch.added.length)
          await tx.rolePermission.createMany({
            data: ch.added.map((permissionId) => ({ roleId: ch.roleId, permissionId, applicationId: appId })),
            skipDuplicates: true,
          });
      }
    });
    return changes;
  }

  // ---- app access
  /** Claims for a token: roles + full permission keys of ONE app, or null when the member has no access. */
  async claimsFor(orgMemberId: string, app: { id: string; slug: string }) {
    const access = await this.db.appAccess.findUnique({
      where: { orgMemberId_applicationId: { orgMemberId, applicationId: app.id } },
      include: {
        roles: { include: { role: { include: { permissions: { include: { permission: true } } } } } },
        permissions: { include: { permission: true } },
        entitlement: { select: { suspendedAt: true } },
      },
    });
    // the application itself may have stopped this person, or the whole org, for itself
    if (!access || access.suspendedAt || access.entitlement.suspendedAt) return null;
    const roles = access.roles.map((r) => r.role);
    // the roles' permissions plus the member's direct grants (exceptions; never removals)
    const fromRoles = roles.flatMap((r) => r.permissions.map((rp) => permKey(app.slug, rp.permission)));
    const direct = access.permissions.map((g) => permKey(app.slug, g.permission));
    return {
      roles: uniq(roles.map((r) => r.name)).sort(),
      permissions: uniq([...fromRoles, ...direct]).sort(),
    };
  }
  async appsOf(memberIds: string[]) {
    const rows = await this.db.appAccess.findMany({
      where: { orgMemberId: { in: memberIds }, entitlement: { application: { system: false } } },
      select: {
        orgMemberId: true,
        suspendedAt: true,
        entitlement: {
          select: {
            suspendedAt: true,
            application: { select: { id: true, name: true, clientId: true, iconUpdatedAt: true, status: true } },
          },
        },
        roles: { select: { role: { select: { name: true } } } },
      },
      orderBy: { entitlement: { application: { name: "asc" } } },
    });
    return rows.map(({ entitlement: { application: a, suspendedAt }, ...r }) => ({
      memberId: r.orgMemberId,
      id: a.id,
      name: a.name,
      iconUrl: appIconUrl(a),
      roles: r.roles.map((x) => x.role.name).sort(),
      open: !r.suspendedAt && !suspendedAt && a.status === "ACTIVE",
    }));
  }
  async listAccess(userId: string, orgId: string, memberId: string) {
    const facts = await this.d.orgs.assertCanRead(userId, orgId);
    const member = await this.d.orgs.getMemberById(orgId, memberId);
    if (member.userId !== userId) this.d.policy.assert(this.d.policy.readMembers(facts)); // your own is always yours to see
    const rows = await this.db.appAccess.findMany({ where: { orgMemberId: memberId, orgId }, include: { roles: true, permissions: true } });
    return rows.map((a) => ({
      applicationId: a.applicationId,
      suspendedByApp: a.suspendedAt !== null,
      roleIds: a.roles.map((r) => r.roleId),
      permissionIds: a.permissions.map((p) => p.permissionId),
    }));
  }

  /** Replaces the member's role set for one app. The policy is evaluated on the diff. */
  async setAccess(userId: string, orgId: string, memberId: string, appId: string, roleIds: string[]): Promise<AccessChange> {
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
    const app = await this.d.apps.mustGet(appId);
    // Aegis roles: only powers the actor holds may be given
    if (app.system)
      policy.assert(policy.giveAegis(facts, await this.aegisKeys({ roleIds: roles.filter((x) => !have.has(x.id)).map((x) => x.id) })));
    const change: AccessChange = {
      app: app.slug,
      member: await this.emailOf(member.userId),
      rolesAdded: roles
        .filter((r) => !have.has(r.id))
        .map((r) => r.name)
        .sort(),
      rolesRemoved: [...have.values()]
        .filter((r) => !wanted.includes(r.id))
        .map((r) => r.name)
        .sort(),
      grantsRemoved: [],
    };
    // policy is evaluated even for an empty diff; an un-entitled app with no roles just can't have access
    if (!entitled) return change;
    await this.write(orgId, memberId, appId, wanted);
    return change;
  }
  async removeAccess(userId: string, orgId: string, memberId: string, appId: string): Promise<AccessChange> {
    const change = await this.setAccess(userId, orgId, memberId, appId, []);
    const access = await this.db.appAccess.findUnique({
      where: { orgMemberId_applicationId: { orgMemberId: memberId, applicationId: appId } },
      include: { permissions: { include: { permission: true } } },
    });
    // direct grants go with the access record: only an OWNER / staff may drop them
    if (access?.permissions.length) this.d.policy.assert(this.d.policy.grantPermissions(await this.d.orgs.actorFacts(userId, orgId), true));
    change.grantsRemoved = (access?.permissions ?? []).map((g) => permKey(change.app, g.permission)).sort();
    await this.db.appAccess.deleteMany({ where: { orgMemberId: memberId, orgId, applicationId: appId } });
    return change;
  }

  private async emailOf(userId: string) {
    return (await this.db.user.findUnique({ where: { id: userId }, select: { email: true } }))?.email ?? userId;
  }

  async setGrants(userId: string, orgId: string, memberId: string, appId: string, permissionIds: string[]): Promise<GrantChange> {
    const { orgs, policy } = this.d;
    await orgs.assertCanRead(userId, orgId); // another tenant: 404, not 403
    const facts = await orgs.actorFacts(userId, orgId);
    const member = await orgs.getMemberById(orgId, memberId);
    policy.assert(policy.grantPermissions(facts, await orgs.entitled(orgId, appId)));
    const app = await this.d.apps.mustGet(appId);
    const wanted = uniq(permissionIds);
    const perms = await this.db.permission.findMany({ where: { id: { in: wanted } } });
    if (perms.length !== wanted.length || perms.some((p) => p.applicationId !== appId))
      throw unprocessable("Unknown permission or permission of another application");
    const current = await this.db.appAccess.findUnique({
      where: { orgMemberId_applicationId: { orgMemberId: memberId, applicationId: appId } },
      include: { permissions: { include: { permission: true } } },
    });
    const have = new Map((current?.permissions ?? []).map((g) => [g.permissionId, g.permission]));
    const key = (p: { resource: string; action: string }) => permKey(app.slug, p);
    const added = perms.filter((p) => !have.has(p.id));
    if (app.system) policy.assert(policy.giveAegis(facts, await this.aegisKeys({ permissionIds: added.map((p) => p.id) })));
    const removed = [...have.entries()].filter(([id]) => !wanted.includes(id));
    if (added.length || removed.length)
      await this.db.$transaction(async (tx) => {
        const a = await tx.appAccess.upsert({
          where: { orgMemberId_applicationId: { orgMemberId: memberId, applicationId: appId } },
          create: { orgMemberId: memberId, orgId, applicationId: appId },
          update: {},
        });
        if (removed.length)
          await tx.appAccessPermission.deleteMany({ where: { appAccessId: a.id, permissionId: { in: removed.map(([id]) => id) } } });
        if (added.length)
          await tx.appAccessPermission.createMany({
            data: added.map((p) => ({ appAccessId: a.id, permissionId: p.id, applicationId: appId })),
            skipDuplicates: true,
          });
      });
    return {
      app: app.slug,
      member: await this.emailOf(member.userId),
      added: added.map(key).sort(),
      removed: removed.map(([, p]) => key(p)).sort(),
      now: perms.map(key).sort(),
    };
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
  async checkInviteRoles(userId: string, orgId: string, invitedRole: OrgRole, roleIds: string[], again = false) {
    const { orgs, policy } = this.d;
    const facts = await orgs.actorFacts(userId, orgId);
    const found = await this.db.role.findMany({ where: { id: { in: uniq(roleIds) } } });
    if (!again && found.length !== uniq(roleIds).length) throw unprocessable("Unknown role");
    const ent = new Map<string, boolean>();
    for (const r of found) if (!ent.has(r.applicationId)) ent.set(r.applicationId, await orgs.entitled(orgId, r.applicationId));
    const roles = again ? found.filter((r) => ent.get(r.applicationId)) : found;
    policy.assert(
      policy.assignAppRoles(
        facts,
        { orgRole: invitedRole },
        roles.map((r) => ({ delegable: r.delegable, entitled: ent.get(r.applicationId)! })),
      ),
    );
    const aegisRoles = [];
    for (const x of roles) if (await this.isSystemApp(x.applicationId)) aegisRoles.push(x.id);
    if (aegisRoles.length) policy.assert(policy.giveAegis(facts, await this.aegisKeys({ roleIds: aegisRoles })));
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
