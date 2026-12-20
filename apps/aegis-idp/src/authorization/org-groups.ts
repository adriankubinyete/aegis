// The access groups of a company: each opens applications, with roles in them, for the people in it. The rules are the
// ones of giving the same roles by hand (policy.assignAppRoles), so a group never gives more than who manages it could.
import { conflict, notFound, unprocessable } from "../common/errors";
import { isUniqueViolation } from "../common/guards";
import type { Db } from "../database";
import type { OrganizationsService } from "../organizations";
import type { GroupApps, OrgGroupsService, OrgGroupView, PolicyService } from "./contract";
import type { OrgRole, PolicyActor } from "./policy";

type Tx = Parameters<Parameters<Db["$transaction"]>[0]>[0];
type RoleRow = { id: string; applicationId: string; delegable: boolean };
export const MAX_ORG_GROUPS = 100;
const uniq = <T>(a: T[]) => [...new Set(a)];
const shape = {
  apps: { include: { roles: { include: { role: { select: { id: true, applicationId: true, delegable: true } } } } } },
  _count: { select: { members: true } },
} as const;
type Row = {
  id: string;
  name: string;
  apps: { applicationId: string; roles: { role: RoleRow }[] }[];
  _count: { members: number };
};
const view = (g: Row): OrgGroupView => ({
  id: g.id,
  name: g.name,
  members: g._count.members,
  apps: g.apps.map((a) => ({ applicationId: a.applicationId, roleIds: a.roles.map((r) => r.role.id) })),
});
const rolesOf = (g: Row) => g.apps.flatMap((a) => a.roles.map((r) => r.role));
const hasApp = (l: GroupApps, app: string) => l.some((a) => a.applicationId === app);

export class PrismaOrgGroupsService implements OrgGroupsService {
  constructor(
    private db: Db,
    private d: { orgs: OrganizationsService; policy: PolicyService },
  ) {}

  async list(userId: string, orgId: string, memberId?: string) {
    this.d.policy.assert(this.d.policy.readMembers(await this.d.orgs.assertCanRead(userId, orgId)));
    const where = { orgId, ...(memberId ? { members: { some: { orgMemberId: memberId } } } : {}) };
    return (await this.db.orgGroup.findMany({ where, include: shape, orderBy: { name: "asc" } })).map(view);
  }
  /** who may change groups here; 404 for an org they cannot see */
  private async manager(userId: string, orgId: string) {
    return this.d.orgs.assertCanRead(userId, orgId);
  }
  private async mustGet(orgId: string, id: string, db: Db | Tx = this.db): Promise<Row> {
    const g = await db.orgGroup.findFirst({ where: { id, orgId }, include: shape });
    if (!g) throw notFound("Access group");
    return g;
  }
  /** `who`: the role in the company of everyone it touches; `changed`: the roles given or taken */
  private assertMayChange(a: PolicyActor, who: OrgRole[], changed: RoleRow[], released = true) {
    const { policy } = this.d;
    const roles = changed.map((r) => ({ delegable: r.delegable, entitled: true }));
    if (!released) roles.push({ delegable: true, entitled: false });
    for (const orgRole of who.length ? uniq(who) : (["MEMBER"] as const)) policy.assert(policy.assignAppRoles(a, { orgRole }, roles));
  }
  /** The wanted applications, checked: each role is of the application it is listed under. */
  private async checked(orgId: string, apps: GroupApps) {
    const appIds = apps.map((a) => a.applicationId);
    if (uniq(appIds).length !== appIds.length) throw unprocessable("An application is listed twice");
    const [links, roles] = await Promise.all([
      this.db.orgApplication.count({ where: { orgId, applicationId: { in: appIds } } }),
      this.db.role.findMany({
        where: { id: { in: apps.flatMap((a) => a.roleIds) } },
        select: { id: true, applicationId: true, delegable: true },
      }),
    ]);
    const appOf = new Map(roles.map((r) => [r.id, r.applicationId]));
    if (apps.some((a) => a.roleIds.some((r) => appOf.get(r) !== a.applicationId)))
      throw unprocessable("Unknown role or role of another application");
    return { roles, released: links === appIds.length };
  }
  private async peopleIn(id: string, db: Db | Tx = this.db) {
    const rows = await db.orgGroupMember.findMany({ where: { groupId: id }, select: { member: { select: { orgRole: true } } } });
    return rows.map((r) => r.member.orgRole as OrgRole);
  }
  private async named<T>(run: () => Promise<T>) {
    try {
      return await run();
    } catch (e) {
      throw isUniqueViolation(e) ? conflict("An access group with this name already exists") : e;
    }
  }
  /** the group cannot gain a role or a person between the check and the write */
  private lock = (tx: Tx, id: string) => tx.$queryRaw`SELECT 1 FROM "OrgGroup" WHERE "id" = ${id}::uuid FOR UPDATE`;
  /** Writes only the difference: an application hears about a group only when something of it changed. */
  private async write(tx: Tx, orgId: string, groupId: string, apps: GroupApps, was: GroupApps = []) {
    const roles = apps.flatMap((a) => uniq(a.roleIds).map((roleId) => ({ groupId, roleId, applicationId: a.applicationId })));
    const closed = was.filter((a) => !hasApp(apps, a.applicationId)).map((a) => a.applicationId);
    if (closed.length) await tx.orgGroupApp.deleteMany({ where: { groupId, applicationId: { in: closed } } });
    await tx.orgGroupApp.createMany({
      data: apps.filter((a) => !hasApp(was, a.applicationId)).map(({ applicationId }) => ({ groupId, orgId, applicationId })),
    });
    await tx.orgGroupRole.deleteMany({ where: { groupId, roleId: { notIn: roles.map((r) => r.roleId) } } });
    await tx.orgGroupRole.createMany({ data: roles, skipDuplicates: true });
  }

  async create(userId: string, orgId: string, i: { name: string; apps: GroupApps; memberIds: string[] }) {
    const a = await this.manager(userId, orgId);
    const memberIds = uniq(i.memberIds);
    const { roles, released } = await this.checked(orgId, i.apps);
    const people = await this.db.orgMember.findMany({ where: { orgId, id: { in: memberIds } }, select: { orgRole: true } });
    if (people.length !== memberIds.length) throw unprocessable("Unknown member");
    const who = people.map((p) => p.orgRole as OrgRole);
    this.assertMayChange(a, who, roles, released);
    if ((await this.db.orgGroup.count({ where: { orgId } })) >= MAX_ORG_GROUPS)
      throw conflict(`An organization has at most ${MAX_ORG_GROUPS} access groups`);
    return this.named(() =>
      this.db.$transaction(async (tx) => {
        const g = await tx.orgGroup.create({ data: { orgId, name: i.name } });
        await this.write(tx, orgId, g.id, i.apps);
        await tx.orgGroupMember.createMany({ data: memberIds.map((orgMemberId) => ({ groupId: g.id, orgMemberId, orgId })) });
        return view(await this.mustGet(orgId, g.id, tx));
      }),
    );
  }
  async update(userId: string, orgId: string, id: string, i: { name?: string; apps?: GroupApps }) {
    const a = await this.manager(userId, orgId);
    const next = i.apps && (await this.checked(orgId, i.apps));
    return this.named(() =>
      this.db.$transaction(async (tx) => {
        await this.lock(tx, id);
        const was = await this.mustGet(orgId, id, tx);
        const old = rolesOf(was);
        const missing = (from: RoleRow[], of: RoleRow[]) => from.filter((r) => !of.some((o) => o.id === r.id));
        const moved = next ? [...missing(next.roles, old), ...missing(old, next.roles)] : [];
        // renaming touches nobody's access
        this.assertMayChange(a, next ? await this.peopleIn(id, tx) : [], moved, next?.released);
        if (i.name !== undefined) await tx.orgGroup.update({ where: { id }, data: { name: i.name } });
        if (i.apps) await this.write(tx, orgId, id, i.apps, view(was).apps);
        return { group: view(await this.mustGet(orgId, id, tx)), from: was.name };
      }),
    );
  }
  async remove(userId: string, orgId: string, id: string) {
    const a = await this.manager(userId, orgId);
    return this.db.$transaction(async (tx) => {
      await this.lock(tx, id);
      const g = await this.mustGet(orgId, id, tx);
      this.assertMayChange(a, await this.peopleIn(id, tx), rolesOf(g));
      await tx.orgGroup.delete({ where: { id } });
      return { name: g.name };
    });
  }
  async setMember(userId: string, orgId: string, id: string, memberId: string, on: boolean) {
    const a = await this.manager(userId, orgId);
    const m = await this.db.orgMember.findFirst({ where: { id: memberId, orgId }, include: { user: { select: { email: true } } } });
    if (!m) throw notFound("Member");
    return this.db.$transaction(async (tx) => {
      await this.lock(tx, id);
      const g = await this.mustGet(orgId, id, tx);
      this.assertMayChange(a, [m.orgRole as OrgRole], rolesOf(g));
      if (on) await tx.orgGroupMember.createMany({ data: [{ groupId: id, orgMemberId: memberId, orgId }], skipDuplicates: true });
      else await tx.orgGroupMember.deleteMany({ where: { groupId: id, orgMemberId: memberId } });
      return { group: g.name, member: m.user.email };
    });
  }

  async checkInvite(userId: string, orgId: string, invitedRole: OrgRole, groupIds: string[], again = false) {
    if (!groupIds.length) return;
    const wanted = uniq(groupIds);
    const groups = await this.db.orgGroup.findMany({ where: { orgId, id: { in: wanted } }, include: shape });
    if (!again && groups.length !== wanted.length) throw unprocessable("Unknown access group");
    this.assertMayChange(await this.d.orgs.actorFacts(userId, orgId), [invitedRole], groups.flatMap(rolesOf));
  }
  async joinApproved(orgId: string, memberId: string, groupIds: string[]) {
    if (!groupIds.length) return;
    const groups = await this.db.orgGroup.findMany({ where: { orgId, id: { in: groupIds } }, select: { id: true } });
    await this.db.orgGroupMember.createMany({
      data: groups.map((g) => ({ groupId: g.id, orgMemberId: memberId, orgId })),
      skipDuplicates: true,
    });
  }
}
