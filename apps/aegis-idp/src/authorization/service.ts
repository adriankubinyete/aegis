import type { ApplicationsService } from "../applications";
import { opensApp } from "../common/app-access";
import { AppError, conflict, notFound, unprocessable } from "../common/errors";
import { isUniqueViolation } from "../common/guards";
import { appIconUrl } from "../common/images";
import type { Db } from "../database";
import type { OrganizationsService } from "../organizations";
import { NEEDS_CATALOG } from "./aegis-catalog";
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

  // ---- catalog (catalog:manage writes; who works with it or runs a company reads)
  private async catalogManager(userId: string) {
    this.d.policy.assert(this.d.policy.manageCatalog(await this.d.orgs.platformFacts(userId)));
  }
  async assertCanReadCatalog(userId: string) {
    const { perms } = await this.d.orgs.platformFacts(userId);
    if (NEEDS_CATALOG.some((p) => perms.has(p))) return;
    if ((await this.d.orgs.activeMemberships(userId)).some((m) => m.orgRole !== "MEMBER")) return;
    throw new AppError(403, "forbidden", "Forbidden");
  }

  async createRole(userId: string, appId: string, i: { name: string; delegable: boolean }) {
    await this.catalogManager(userId);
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
    await this.catalogManager(userId);
    try {
      return await this.db.role.update({ where: { id: roleId }, data, include: { permissions: true } });
    } catch (e) {
      throw isUniqueViolation(e) ? conflict("Role name already exists in this application") : e;
    }
  }
  async deleteRole(userId: string, roleId: string) {
    await this.catalogManager(userId);
    const role = await this.db.role.findUnique({ where: { id: roleId } });
    await this.db.role.delete({ where: { id: roleId } });
    return { applicationId: role?.applicationId ?? null };
  }
  async deleteRoles(userId: string, appId: string, roleIds: string[]) {
    await this.catalogManager(userId);
    await this.d.apps.mustGet(appId);
    const roles = await this.db.role.findMany({ where: { id: { in: uniq(roleIds) }, applicationId: appId } });
    if (roles.length !== uniq(roleIds).length) throw unprocessable("Unknown role or role of another application");
    await this.db.role.deleteMany({ where: { id: { in: roles.map((x) => x.id) } } });
    return roles.map((x) => x.name).sort();
  }

  async createPermission(userId: string, appId: string, i: { resource: string; action: string }) {
    await this.catalogManager(userId);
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
    await this.catalogManager(userId);
    const p = await this.db.permission.findUnique({ where: { id: permId } });
    await this.db.permission.delete({ where: { id: permId } });
    return { applicationId: p?.applicationId ?? null };
  }
  async deletePermissions(userId: string, appId: string, by: { permissionIds?: string[]; resource?: string }) {
    await this.catalogManager(userId);
    const app = await this.d.apps.mustGet(appId);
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
    await this.catalogManager(userId);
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

  async setMatrix(userId: string, appId: string, roles: { roleId: string; permissionIds: string[] }[]): Promise<MatrixChange[]> {
    await this.catalogManager(userId);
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
    const applicationId = app.id;
    const roleRows = { include: { role: { include: { permissions: { include: { permission: true } } } } } } as const;
    const [link, access, groups] = await Promise.all([
      // the application itself may have stopped this person, or the whole org, for itself
      this.db.orgApplication.findFirst({
        where: {
          applicationId,
          suspendedAt: null,
          org: { members: { some: { id: orgMemberId } } },
          suspensions: { none: { orgMemberId } },
        },
        select: { everyone: true, application: { select: { kind: true } } },
      }),
      this.db.appAccess.findUnique({
        where: { orgMemberId_applicationId: { orgMemberId, applicationId } },
        include: { roles: roleRows, permissions: { include: { permission: true } } },
      }),
      this.db.orgGroupApp.findMany({
        where: { applicationId, group: { members: { some: { orgMemberId } } } },
        include: { roles: roleRows },
      }),
    ]);
    if (!link || (!access && !groups.length && !link.everyone)) return null;
    if (link.application.kind === "INTEGRATED") return { roles: [], permissions: [] }; // the application decides
    const roles = [...(access?.roles ?? []), ...groups.flatMap((g) => g.roles)].map((r) => r.role);
    // the roles' permissions plus the member's direct grants (exceptions; never removals)
    const fromRoles = roles.flatMap((r) => r.permissions.map((rp) => permKey(app.slug, rp.permission)));
    const direct = (access?.permissions ?? []).map((g) => permKey(app.slug, g.permission));
    return {
      roles: uniq(roles.map((r) => r.name)).sort(),
      permissions: uniq([...fromRoles, ...direct]).sort(),
    };
  }
  async appsOf(memberIds: string[]) {
    const roles = { select: { role: { select: { name: true } } } } as const;
    const way = { applicationId: true, roles } as const;
    const of = { orgMemberId: { in: memberIds } };
    const [direct, viaGroup, open, stopped] = await Promise.all([
      this.db.appAccess.findMany({ where: of, select: { orgMemberId: true, orgId: true, ...way } }),
      this.db.orgGroupMember.findMany({
        where: of,
        select: { orgMemberId: true, orgId: true, group: { select: { apps: { select: way } } } },
      }),
      this.db.orgMember.findMany({
        where: { id: { in: memberIds }, org: { apps: { some: { everyone: true } } } },
        select: { id: true, orgId: true, org: { select: { apps: { where: { everyone: true }, select: { applicationId: true } } } } },
      }),
      this.db.appSuspension.findMany({ where: of, select: { orgMemberId: true, applicationId: true } }),
    ]);
    const key = (m: string, a: string) => `${m}.${a}`;
    const ways = [
      ...direct,
      ...viaGroup.flatMap((m) => m.group.apps.map((a) => ({ ...a, orgMemberId: m.orgMemberId, orgId: m.orgId }))),
      ...open.flatMap((m) => m.org.apps.map((a) => ({ ...a, roles: [], orgMemberId: m.id, orgId: m.orgId }))),
    ];
    const links = await this.db.orgApplication.findMany({
      where: { orgId: { in: uniq(ways.map((w) => w.orgId)) }, applicationId: { in: uniq(ways.map((w) => w.applicationId)) } },
      select: {
        orgId: true,
        applicationId: true,
        suspendedAt: true,
        application: { select: { name: true, clientId: true, iconUpdatedAt: true, status: true, kind: true } },
      },
    });
    const linkOf = new Map(links.map((l) => [key(l.orgId, l.applicationId), l]));
    const off = new Set(stopped.map((s) => key(s.orgMemberId, s.applicationId)));
    return [...Map.groupBy(ways, (w) => key(w.orgMemberId, w.applicationId)).entries()]
      .map(([k, all]) => {
        const { orgMemberId, orgId, applicationId } = all[0]!;
        const { application: a, suspendedAt } = linkOf.get(key(orgId, applicationId))!;
        return {
          memberId: orgMemberId,
          id: applicationId,
          name: a.name,
          iconUrl: appIconUrl(a),
          roles: a.kind === "INTEGRATED" ? [] : uniq(all.flatMap((w) => w.roles.map((r) => r.role.name))).sort(),
          open: !off.has(k) && !suspendedAt && a.status === "ACTIVE",
        };
      })
      .sort((a, b) => a.name.localeCompare(b.name));
  }
  async listAccess(userId: string, orgId: string, memberId: string) {
    const facts = await this.d.orgs.assertCanRead(userId, orgId);
    const member = await this.d.orgs.getMemberById(orgId, memberId);
    if (member.userId !== userId) this.d.policy.assert(this.d.policy.readMembers(facts)); // your own is always yours to see
    const [direct, viaGroup, open, stopped] = await Promise.all([
      this.db.appAccess.findMany({ where: { orgMemberId: memberId, orgId }, include: { roles: true, permissions: true } }),
      this.db.orgGroup.findMany({
        where: { orgId, members: { some: { orgMemberId: memberId } } },
        include: { apps: { include: { roles: true } } },
        orderBy: { name: "asc" },
      }),
      this.db.orgApplication.findMany({ where: { orgId, everyone: true }, select: { applicationId: true } }),
      this.db.appSuspension.findMany({ where: { orgMemberId: memberId }, select: { applicationId: true } }),
    ]);
    const appIds = uniq([...direct, ...viaGroup.flatMap((g) => g.apps), ...open].map((a) => a.applicationId));
    return appIds.map((applicationId) => {
      const mine = direct.find((x) => x.applicationId === applicationId);
      const ids = (g: (typeof viaGroup)[number]) =>
        g.apps.find((x) => x.applicationId === applicationId)?.roles.map((r) => r.roleId) ?? null;
      return {
        applicationId,
        suspendedByApp: stopped.some((s) => s.applicationId === applicationId),
        everyone: open.some((o) => o.applicationId === applicationId),
        direct: !!mine,
        roleIds: mine?.roles.map((r) => r.roleId) ?? [],
        permissionIds: mine?.permissions.map((p) => p.permissionId) ?? [],
        groups: viaGroup.flatMap((g) => {
          const roleIds = ids(g);
          return roleIds ? [{ id: g.id, name: g.name, roleIds }] : [];
        }),
      };
    });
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
    await this.d.orgs.assertCanRead(userId, orgId); // before the 409 below, which says something about the org
    if (await this.db.orgApplication.count({ where: { orgId, applicationId: appId, everyone: true } }))
      throw conflict("Every member of the organization enters this application");
    const change = await this.setAccess(userId, orgId, memberId, appId, []);
    const access = await this.db.appAccess.findUnique({
      where: { orgMemberId_applicationId: { orgMemberId: memberId, applicationId: appId } },
      include: { permissions: { include: { permission: true } } },
    });
    // direct grants go with the access record: dropping them needs the right to give them
    if (access?.permissions.length) this.d.policy.assert(this.d.policy.grantPermissions(await this.d.orgs.actorFacts(userId, orgId), true));
    change.grantsRemoved = (access?.permissions ?? []).map((g) => permKey(change.app, g.permission)).sort();
    await this.db.$transaction(async (tx) => {
      await tx.appAccess.deleteMany({ where: { orgMemberId: memberId, orgId, applicationId: appId } });
      // what the application itself suspended goes with the last way in; while a group still opens it, it stays
      if (!(await tx.orgMember.count({ where: { id: memberId, ...opensApp(appId) } })))
        await tx.appSuspension.deleteMany({ where: { orgMemberId: memberId, applicationId: appId } });
    });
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
    return roles;
  }
  /** Applies already-approved roles (invitation accept). Entitlement is still enforced by the DB. */
  async grantApproved(orgId: string, memberId: string, roleIds: string[], invitedBy: string | null) {
    const roles = await this.db.role.findMany({ where: { id: { in: roleIds } } });
    for (const appId of uniq([...roles.map((r) => r.applicationId), ...(invitedBy ? [invitedBy] : [])])) {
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
