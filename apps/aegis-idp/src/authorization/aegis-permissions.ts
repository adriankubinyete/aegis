// What a person may do in Aegis, read from the database on every call (never cached: CLAUDE.md forbids caching
// memberships and claims), and who changes it. A change counts on the next request.
import { conflict, notFound, unprocessable } from "../common/errors";
import { isUniqueViolation } from "../common/guards";
import type { Db } from "../database";
import { ABOUT_ORGS, AEGIS_PERMISSIONS, type AegisPermission, ALL_PERMISSIONS, COMPANY_ROLES } from "./aegis-catalog";
import type { AegisGroupView, AegisPermissionsService, PolicyService } from "./contract";
import type { OrgRole } from "./policy";

type Tx = Parameters<Parameters<Db["$transaction"]>[0]>[0];
export const MAX_AEGIS_GROUPS = 50;
/** the list is read whole, so it is bounded here */
export const MAX_AEGIS_PEOPLE = 500;
const KNOWN = new Set<string>(ALL_PERMISSIONS);
const uniq = <T>(a: T[]) => [...new Set(a)];
const known = (keys: string[]) => keys.filter((k): k is AegisPermission => KNOWN.has(k));
const inCompany = (keys: string[]) => known(keys).filter((k) => AEGIS_PERMISSIONS[k] === "org");
const differ = (a: string[], b: string[]) => [...a.filter((x) => !b.includes(x)), ...b.filter((x) => !a.includes(x))];
const activeAdmin = { admin: true, user: { status: "ACTIVE" as const } };

export class PrismaAegisPermissionsService implements AegisPermissionsService {
  constructor(
    private db: Db,
    private policy: PolicyService,
    /** the first account (SEED_OWNER_LOGIN): it never stops being an admin */
    private root?: string,
  ) {}

  // ---- what a person may do
  async roleKeys(orgRole: OrgRole) {
    const r = await this.db.companyRole.findUnique({ where: { role: orgRole } });
    return inCompany(r?.permissions ?? []);
  }
  async hasAccess(userId: string) {
    return (await this.db.aegisMember.count({ where: { userId } })) > 0;
  }
  /**
   * - an admin: everything, always (code, not data: the lockout floor);
   * - the sum of their groups of Aegis, in Aegis as a whole and in every organization;
   * - in an active company where they are an active member, also what their role there gives.
   */
  async actor(userId: string, orgId: string | null) {
    const me = await this.db.aegisMember.findFirst({
      where: { userId, user: { status: "ACTIVE" } },
      select: { admin: true, groups: { select: { group: { select: { permissions: true } } } } },
    });
    if (me?.admin) return { admin: true, everyOrg: true, perms: new Set<AegisPermission>(ALL_PERMISSIONS) };
    const perms = new Set(known((me?.groups ?? []).flatMap((g) => g.group.permissions)));
    const everyOrg = ABOUT_ORGS.some((p) => perms.has(p));
    if (orgId) {
      const m = await this.db.orgMember.findFirst({
        where: { orgId, userId, status: "ACTIVE", user: { status: "ACTIVE" }, org: { status: "ACTIVE" } },
        select: { orgRole: true },
      });
      for (const k of m ? await this.roleKeys(m.orgRole) : []) perms.add(k);
    }
    return { admin: false, everyOrg, perms };
  }
  async scope(userId: string, orgId: string | null) {
    return (await this.actor(userId, orgId)).perms;
  }

  // ---- who changes it
  private async editor(userId: string) {
    const a = { ...(await this.actor(userId, null)), orgRole: null };
    this.policy.assert(this.policy.manageAegis(a));
    return a;
  }
  /** one change of who may do what at a time: two admins taking each other out cannot leave nobody */
  private locked<T>(fn: (tx: Tx) => Promise<T>) {
    return this.db.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended('aegis:access', 0))`;
      return fn(tx);
    });
  }
  /** who is in no group any more and is not an admin has no access to Aegis */
  private sweep = (tx: Tx) => tx.aegisMember.deleteMany({ where: { admin: false, groups: { none: {} } } });

  async people(userId: string) {
    await this.editor(userId);
    const rows = await this.db.aegisMember.findMany({
      include: {
        groups: { select: { groupId: true } },
        user: { select: { email: true, name: true, avatarUpdatedAt: true, status: true } },
      },
      orderBy: [{ admin: "desc" }, { createdAt: "asc" }],
    });
    return rows.map(({ user, ...m }) => ({
      userId: m.userId,
      ...user,
      admin: m.admin,
      fixed: user.email === this.root,
      groupIds: m.groups.map((g) => g.groupId),
    }));
  }
  async setPerson(actorId: string, userId: string, next: { admin: boolean; groupIds: string[] }) {
    const a = await this.editor(actorId);
    const wanted = uniq(next.groupIds);
    return this.locked(async (tx) => {
      const user = await tx.user.findUnique({ where: { id: userId }, select: { email: true, kind: true } });
      if (!user) throw notFound("User");
      if (user.kind !== "HUMAN") throw conflict("A service account has no access to Aegis");
      const was = await tx.aegisMember.findUnique({ where: { userId }, include: { groups: { include: { group: true } } } });
      const groups = await tx.aegisGroup.findMany({ where: { id: { in: wanted } } });
      if (groups.length !== wanted.length) throw unprocessable("Unknown access group");
      if (!was && (await tx.aegisMember.count()) >= MAX_AEGIS_PEOPLE)
        throw conflict(`At most ${MAX_AEGIS_PEOPLE} people have access to Aegis`);
      const before = was?.groups.map((g) => g.group) ?? [];
      this.policy.assert(this.policy.changeAegisAccess(a, { was: !!was?.admin, next: next.admin }));
      const moved = differ(
        before.map((g) => g.id),
        wanted,
      );
      this.policy.assert(
        this.policy.giveAegis(
          a,
          [...before, ...groups].filter((g) => moved.includes(g.id)).flatMap((g) => g.permissions),
        ),
      );
      if (was?.admin && !next.admin) await this.assertMayLoseAdmin(tx, userId, user.email);
      await tx.aegisMember.upsert({ where: { userId }, create: { userId, admin: next.admin }, update: { admin: next.admin } });
      await tx.aegisGroupMember.deleteMany({ where: { userId, groupId: { notIn: wanted } } });
      await tx.aegisGroupMember.createMany({ data: wanted.map((groupId) => ({ groupId, userId })), skipDuplicates: true });
      await this.sweep(tx);
      const names = (l: { name: string }[]) => l.map((g) => g.name).sort();
      return {
        member: user.email,
        first: !was,
        changed: moved.length > 0 || !!was?.admin !== next.admin,
        admin: next.admin,
        wasAdmin: !!was?.admin,
        added: names(groups.filter((g) => moved.includes(g.id))),
        removed: names(before.filter((g) => moved.includes(g.id))),
      };
    });
  }

  private async assertMayLoseAdmin(tx: Tx, userId: string, email: string) {
    if (email === this.root) throw conflict("The first account always has full access");
    if (!(await tx.aegisMember.count({ where: { ...activeAdmin, userId: { not: userId } } })))
      throw conflict("Aegis needs at least one person with full access");
  }

  private view = (g: { id: string; name: string; permissions: string[]; _count: { members: number } }): AegisGroupView => ({
    id: g.id,
    name: g.name,
    permissions: known(g.permissions),
    members: g._count.members,
  });
  async groups(userId: string) {
    await this.editor(userId);
    const rows = await this.db.aegisGroup.findMany({ include: { _count: { select: { members: true } } }, orderBy: { name: "asc" } });
    return rows.map(this.view);
  }
  private async named<T>(run: () => Promise<T>) {
    try {
      return await run();
    } catch (e) {
      throw isUniqueViolation(e) ? conflict("An access group with this name already exists") : e;
    }
  }
  async createGroup(userId: string, i: { name: string; permissions: string[] }) {
    const a = await this.editor(userId);
    const permissions = uniq(i.permissions);
    this.policy.assert(this.policy.giveAegis(a, permissions));
    if ((await this.db.aegisGroup.count()) >= MAX_AEGIS_GROUPS) throw conflict(`Aegis has at most ${MAX_AEGIS_GROUPS} access groups`);
    const g = await this.named(() => this.db.aegisGroup.create({ data: { name: i.name, permissions } }));
    return this.view({ ...g, _count: { members: 0 } });
  }
  async updateGroup(userId: string, id: string, i: { name?: string; permissions?: string[] }) {
    const a = await this.editor(userId);
    return this.locked(async (tx) => {
      const was = await tx.aegisGroup.findUnique({ where: { id } });
      if (!was) throw notFound("Access group");
      const next = i.permissions ? uniq(i.permissions) : known(was.permissions);
      this.policy.assert(this.policy.giveAegis(a, differ(known(was.permissions), next)));
      const g = await this.named(() =>
        tx.aegisGroup.update({
          where: { id },
          data: { name: i.name, permissions: next },
          include: { _count: { select: { members: true } } },
        }),
      );
      return {
        group: this.view(g),
        from: was.name,
        added: next.filter((k) => !was.permissions.includes(k)).sort(),
        removed: known(was.permissions)
          .filter((k) => !next.includes(k))
          .sort(),
      };
    });
  }
  async removeGroup(userId: string, id: string) {
    const a = await this.editor(userId);
    return this.locked(async (tx) => {
      const g = await tx.aegisGroup.findUnique({ where: { id } });
      if (!g) throw notFound("Access group");
      this.policy.assert(this.policy.giveAegis(a, known(g.permissions)));
      await tx.aegisGroup.delete({ where: { id } });
      await this.sweep(tx);
      return { name: g.name };
    });
  }

  async companyRoles(userId: string) {
    await this.editor(userId);
    const of = async (role: OrgRole) => ({ role, permissions: await this.roleKeys(role) });
    return Promise.all([of("OWNER"), of("ADMIN"), of("MEMBER")]);
  }
  async setCompanyRole(userId: string, role: OrgRole, permissions: string[]) {
    const a = await this.editor(userId);
    const was: string[] = await this.roleKeys(role);
    const next = uniq(permissions);
    this.policy.assert(this.policy.giveAegis(a, differ(was, next)));
    await this.db.companyRole.upsert({ where: { role }, create: { role, permissions: next }, update: { permissions: next } });
    return { added: next.filter((k) => !was.includes(k)).sort(), removed: was.filter((k) => !next.includes(k)).sort() };
  }

  // ---- boot
  async ensureCompanyRoles() {
    await this.db.companyRole.createMany({
      data: Object.entries(COMPANY_ROLES).map(([role, p]) => ({ role: role as OrgRole, permissions: [...p] })),
      skipDuplicates: true, // an edited role stays as it is
    });
  }
  async ensureAdmin(userId: string) {
    await this.db.aegisMember.upsert({ where: { userId }, create: { userId, admin: true }, update: { admin: true } });
  }
  async assertNotLastAdmin(userId: string) {
    const [mine, others] = await Promise.all([
      this.db.aegisMember.count({ where: { userId, admin: true } }),
      this.db.aegisMember.count({ where: { ...activeAdmin, userId: { not: userId } } }),
    ]);
    if (mine && !others) throw conflict("Aegis needs at least one person with full access");
  }
}
