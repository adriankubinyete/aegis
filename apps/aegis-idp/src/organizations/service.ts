import type { AegisPermissionsService, OrgRole, PolicyActor, PolicyService } from "../authorization";
import { activePerson, noApp, noFactor } from "../common/attention";
import { type Cache, cached } from "../common/cache";
import { conflict, forbidden, notFound } from "../common/errors";
import { isUniqueViolation } from "../common/guards";
import { checkImage, appIconUrl as iconUrl } from "../common/images";
import { afterCursor, cursorOf, orderOf, type PageQuery, type Sort, sorted, toPage } from "../common/paging";
import type { Db } from "../database";
import type { OrganizationsService } from "./contract";

type Status = "ACTIVE" | "SUSPENDED";
export const memberView = (m: {
  id: string;
  orgId: string;
  userId: string;
  orgRole: OrgRole;
  status: Status;
  user: { email: string; name: string; avatarUpdatedAt: Date | null };
}) => ({
  id: m.id,
  orgId: m.orgId,
  userId: m.userId,
  email: m.user.email,
  name: m.user.name,
  avatarUpdatedAt: m.user.avatarUpdatedAt,
  orgRole: m.orgRole,
  status: m.status,
});
const withUser = { user: { select: { email: true, name: true, avatarUpdatedAt: true } } } as const;

const platformKey = (userId: string) => `orgs:platform-role:${userId}`;

export class PrismaOrganizationsService implements OrganizationsService {
  constructor(
    private db: Db,
    private policy: PolicyService,
    private cache: Cache,
    /** what the actor may do, read from the database (the policy decides with it) */
    private aegisPerms: AegisPermissionsService,
  ) {}

  // ---- facts for the PolicyService
  /** Actor relative to one org; null orgId = facts about platform only (e.g. "is staff?"). */
  async facts(userId: string, org: { id: string; kind: string }): Promise<PolicyActor> {
    const rows = await this.db.orgMember.findMany({
      where: {
        userId,
        status: "ACTIVE",
        org: { status: "ACTIVE", OR: [{ kind: "PLATFORM" }, { id: org.id }] },
        user: { status: "ACTIVE" },
      },
      include: { org: { select: { kind: true } } },
    });
    return {
      platformRole: rows.find((r) => r.org.kind === "PLATFORM")?.orgRole ?? null,
      orgRole: rows.find((r) => r.orgId === org.id)?.orgRole ?? null,
      targetIsPlatform: org.kind === "PLATFORM",
      perms: await this.aegisPerms.scope(userId, org.id),
    };
  }
  async actorFacts(userId: string, orgId: string) {
    return this.facts(userId, await this.mustGet(orgId));
  }
  /** Facts for platform-wide actions (no target org). */
  async platformFacts(userId: string): Promise<PolicyActor> {
    return {
      platformRole: await this.readPlatformRole(userId),
      orgRole: null,
      targetIsPlatform: false,
      perms: await this.aegisPerms.scope(userId, null),
    };
  }
  private async readPlatformRole(userId: string) {
    const m = await this.db.orgMember.findFirst({
      where: { userId, status: "ACTIVE", org: { kind: "PLATFORM", status: "ACTIVE" }, user: { status: "ACTIVE" } },
    });
    return m?.orgRole ?? null;
  }
  /** The gates' hot path. Only a platform role is cached, never "none": joining or reactivation counts at once. Member
   *  writes below forget the key; a suspended user's stale role is harmless (suspension revokes every session). */
  private platformRole(userId: string) {
    return cached(this.cache, platformKey(userId), () => this.readPlatformRole(userId));
  }
  async isStaff(userId: string) {
    return this.policy.isStaff({ platformRole: await this.platformRole(userId), orgRole: null, targetIsPlatform: false });
  }
  /** Any active role in the PLATFORM org (MEMBER included): these users need a second factor. */
  async isPlatformMember(userId: string) {
    return (await this.platformRole(userId)) !== null;
  }
  /** Platform members, and whoever belongs to an org that demands it: a password alone is not a session for them. */
  async needsSecondFactor(userId: string) {
    if (await this.isPlatformMember(userId)) return true;
    const strict = { userId, status: "ACTIVE" as const, org: { status: "ACTIVE" as const, requireMfa: true } };
    return (await this.db.orgMember.count({ where: strict })) > 0;
  }
  /** Reads: staff or active member, else 404 (don't reveal other tenants). */
  async assertCanRead(userId: string, orgId: string) {
    const f = await this.actorFacts(userId, orgId);
    if (!this.policy.isStaff(f) && !f.orgRole) throw notFound("Organization");
    return f;
  }

  // ---- orgs
  async entitleAll(applicationId: string) {
    const orgs = await this.db.organization.findMany({ select: { id: true } });
    await this.db.orgApplication.createMany({ data: orgs.map((o) => ({ orgId: o.id, applicationId })), skipDuplicates: true });
  }
  async create(userId: string, i: { slug: string; name: string }) {
    this.policy.assert(this.policy.createOrg(await this.platformFacts(userId)));
    try {
      // a new org can use Aegis itself at once (its roles decide who manages it)
      const system = await this.db.application.findFirst({ where: { system: true }, select: { id: true } });
      return await this.db.organization.create({
        data: { ...i, kind: "CLIENT", ...(system ? { apps: { create: { applicationId: system.id } } } : {}) },
      });
    } catch (e) {
      throw isUniqueViolation(e) ? conflict("Organization slug already exists") : e;
    }
  }
  /** Seed-only: the single PLATFORM org. */
  async ensurePlatform(i: { slug: string; name: string }) {
    return (
      (await this.db.organization.findFirst({ where: { kind: "PLATFORM" } })) ??
      this.db.organization.create({ data: { ...i, kind: "PLATFORM" } })
    );
  }
  getById(id: string) {
    return this.db.organization.findUnique({ where: { id } });
  }
  async mustGet(id: string) {
    return (
      (await this.getById(id)) ??
      (() => {
        throw notFound("Organization");
      })()
    );
  }
  async list(
    userId: string,
    page: PageQuery & Sort & { status?: "ACTIVE" | "SUSPENDED"; kind?: "PLATFORM" | "CLIENT"; managedBy?: string },
  ) {
    const where = {
      ...((await this.isStaff(userId)) ? {} : { members: { some: { userId, status: "ACTIVE" as const } } }),
      ...(page.q
        ? {
            OR: [
              { slug: { contains: page.q, mode: "insensitive" as const } },
              { name: { contains: page.q, mode: "insensitive" as const } },
            ],
          }
        : {}),
      ...(page.status ? { status: page.status } : {}),
      ...(page.kind ? { kind: page.kind } : {}),
      ...(page.managedBy ? { apps: { some: { applicationId: page.managedBy, managed: true } } } : {}),
    };
    const o = sorted(page, cursorOf(page));
    const [rows, total] = await Promise.all([
      this.db.organization.findMany({ where: { AND: [where, o.after] }, orderBy: o.orderBy, skip: page.offset, take: page.limit + 1 }),
      this.db.organization.count({ where }),
    ]);
    return toPage(rows, page.limit, o.key, total);
  }
  async update(userId: string, orgId: string, data: { name?: string; requireMfa?: boolean }) {
    this.policy.assert(this.policy.updateOrg(await this.actorFacts(userId, orgId)));
    return this.db.organization.update({ where: { id: orgId }, data });
  }
  async setIcon(userId: string, orgId: string, img: { type: string; data: Uint8Array<ArrayBuffer> }) {
    this.policy.assert(this.policy.updateOrg(await this.actorFacts(userId, orgId)));
    const [, org] = await this.db.$transaction([
      this.db.orgIcon.upsert({ where: { orgId }, create: { orgId, ...img }, update: img }),
      this.db.organization.update({ where: { id: orgId }, data: { iconUpdatedAt: new Date() } }),
    ]);
    return org;
  }
  async ensureIcon(orgId: string, data: Buffer) {
    if ((await this.mustGet(orgId)).iconUpdatedAt) return;
    const img = checkImage(data);
    await this.db.$transaction([
      this.db.orgIcon.upsert({ where: { orgId }, create: { orgId, ...img }, update: img }),
      this.db.organization.update({ where: { id: orgId }, data: { iconUpdatedAt: new Date() } }),
    ]);
  }
  async removeIcon(userId: string, orgId: string) {
    this.policy.assert(this.policy.updateOrg(await this.actorFacts(userId, orgId)));
    const [, org] = await this.db.$transaction([
      this.db.orgIcon.deleteMany({ where: { orgId } }),
      this.db.organization.update({ where: { id: orgId }, data: { iconUpdatedAt: null } }),
    ]);
    return org;
  }
  icon(orgId: string) {
    return this.db.orgIcon.findUnique({ where: { orgId }, select: { type: true, data: true } });
  }
  async setStatus(userId: string, orgId: string, status: Status) {
    this.policy.assert(this.policy.suspendOrg(await this.actorFacts(userId, orgId)));
    const org = await this.mustGet(orgId);
    if (org.kind === "PLATFORM" && status === "SUSPENDED") throw conflict("The platform organization cannot be suspended");
    return this.db.organization.update({ where: { id: orgId }, data: { status } });
  }

  async remove(userId: string, orgId: string) {
    this.policy.assert(this.policy.deleteOrg(await this.actorFacts(userId, orgId)));
    const org = await this.mustGet(orgId);
    if (org.kind === "PLATFORM") throw conflict("The platform organization cannot be deleted");
    // members, invitations, entitlements, access and the icon go with it (cascades); the people keep their accounts
    await this.db.organization.delete({ where: { id: orgId } });
    return { slug: org.slug, name: org.name };
  }

  // ---- members
  async listMembers(
    userId: string,
    orgId: string,
    page: PageQuery & {
      custom?: boolean;
      orgRole?: OrgRole;
      status?: "ACTIVE" | "SUSPENDED";
      appId?: string;
      attention?: "no_factor" | "no_app";
    },
  ) {
    this.policy.assert(this.policy.readMembers(await this.assertCanRead(userId, orgId)));
    // who is less protected is not for every member to see
    if (page.attention && !(await this.aegisPerms.scope(userId, orgId)).has("members:manage")) throw forbidden();
    const where = {
      orgId,
      ...(page.q
        ? {
            user: {
              OR: [
                { email: { contains: page.q, mode: "insensitive" as const } },
                { name: { contains: page.q, mode: "insensitive" as const } },
              ],
            },
          }
        : {}),
      ...(page.custom ? { access: { some: { permissions: { some: {} } } } } : {}),
      ...(page.orgRole ? { orgRole: page.orgRole } : {}),
      ...(page.status ? { status: page.status } : {}),
      AND: [
        page.appId ? { access: { some: { applicationId: page.appId } } } : {},
        page.attention ? { status: "ACTIVE" as const, user: activePerson } : {},
        page.attention === "no_factor" ? { user: noFactor } : {},
        page.attention === "no_app" ? noApp : {},
      ],
    };
    const [rows, total] = await Promise.all([
      this.db.orgMember.findMany({
        where: { AND: [where, afterCursor("createdAt", "asc", cursorOf(page), (k) => new Date(k))] },
        include: withUser,
        orderBy: orderOf("createdAt", "asc"),
        skip: page.offset,
        take: page.limit + 1,
      }),
      this.db.orgMember.count({ where }),
    ]);
    const p = toPage(rows, page.limit, (m) => m.createdAt.toISOString(), total);
    // "has exceptions" for the page's members only
    const grants = await this.db.appAccessPermission.findMany({
      where: { access: { orgId, orgMemberId: { in: p.items.map((m) => m.id) } } },
      select: { access: { select: { orgMemberId: true } } },
    });
    const custom = new Set(grants.map((g) => g.access.orgMemberId));
    return { ...p, items: p.items.map((m) => ({ ...memberView(m), customAccess: custom.has(m.id) })) };
  }
  /** Locks the org row so concurrent owner changes serialize (last-owner protection). */
  private locked<T>(orgId: string, fn: (tx: Parameters<Parameters<Db["$transaction"]>[0]>[0]) => Promise<T>) {
    return this.db.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM "Organization" WHERE id = ${orgId}::uuid FOR UPDATE`;
      return fn(tx);
    });
  }
  private async target(tx: Parameters<Parameters<Db["$transaction"]>[0]>[0], orgId: string, memberId: string) {
    const m = await tx.orgMember.findFirst({ where: { id: memberId, orgId }, include: withUser });
    if (!m) throw notFound("Member");
    const activeOwners = await tx.orgMember.count({ where: { orgId, orgRole: "OWNER", status: "ACTIVE", user: { status: "ACTIVE" } } });
    return { m, t: { orgRole: m.orgRole as OrgRole, activeOwners } };
  }
  /** giving, taking or touching an org role needs every power it carries (no promotion beyond what you hold) */
  async assertGivesRoles(f: PolicyActor, roles: OrgRole[]) {
    const keys = (await Promise.all([...new Set(roles)].map((r) => this.aegisPerms.roleKeys(r)))).flat();
    this.policy.assert(this.policy.giveAegis(f, keys));
  }
  async changeRole(userId: string, orgId: string, memberId: string, next: OrgRole) {
    const f = await this.actorFacts(userId, orgId);
    const r = await this.locked(orgId, async (tx) => {
      const { m, t } = await this.target(tx, orgId, memberId);
      this.policy.assert(this.policy.changeOrgRole(f, t, next));
      await this.assertGivesRoles(f, [next, t.orgRole]);
      return memberView(await tx.orgMember.update({ where: { id: m.id }, data: { orgRole: next }, include: withUser }));
    });
    await this.cache.del(platformKey(r.userId)); // after the commit, so a concurrent read cannot re-cache the old role
    return r;
  }
  /** suspend / unsuspend (`status`) or delete (`"REMOVED"`). Caller revokes tokens afterwards (management). */
  async disableMember(userId: string, orgId: string, memberId: string, action: "SUSPENDED" | "ACTIVE" | "REMOVED") {
    const f = await this.actorFacts(userId, orgId);
    const r = await this.locked(orgId, async (tx) => {
      const { m, t } = await this.target(tx, orgId, memberId);
      if (action !== "ACTIVE") this.policy.assert(this.policy.disableMember(f, t));
      else this.policy.assert(this.policy.inviteMember(f, m.orgRole)); // re-activating needs the power to grant that role
      await this.assertGivesRoles(f, [t.orgRole]);
      if (action === "REMOVED") {
        await tx.orgMember.delete({ where: { id: m.id } });
        return { ...memberView(m), status: "SUSPENDED" as Status };
      }
      return memberView(await tx.orgMember.update({ where: { id: m.id }, data: { status: action }, include: withUser }));
    });
    await this.cache.del(platformKey(r.userId));
    return r;
  }
  /** Used by invitations after policy was checked at invite time. */
  async addMember(orgId: string, userId: string, orgRole: OrgRole, byAppId: string | null = null) {
    try {
      const m = await this.db.orgMember.create({ data: { orgId, userId, orgRole, createdByAppId: byAppId } });
      await this.cache.del(platformKey(userId));
      return m;
    } catch (e) {
      throw isUniqueViolation(e) ? conflict("Already a member") : e;
    }
  }
  async assertNotOnlyOwner(userId: string) {
    const other = { orgRole: "OWNER" as const, status: "ACTIVE" as const, userId: { not: userId }, user: { status: "ACTIVE" as const } };
    const alone = await this.db.orgMember.count({ where: { userId, orgRole: "OWNER", org: { members: { none: other } } } });
    if (alone) throw conflict("This person is the only owner of an organization; give it another owner or delete it first");
  }
  async forgetPerson(userId: string) {
    await this.cache.del(platformKey(userId));
  }
  getMember(orgId: string, userId: string) {
    return this.db.orgMember.findUnique({ where: { orgId_userId: { orgId, userId } } });
  }
  async getMemberById(orgId: string, memberId: string) {
    const m = await this.db.orgMember.findFirst({ where: { id: memberId, orgId } });
    if (!m) throw notFound("Member");
    return m;
  }
  /** Orgs the user can log in to: ACTIVE member of an ACTIVE org. */
  async activeMemberships(userId: string) {
    const rows = await this.db.orgMember.findMany({
      where: { userId, status: "ACTIVE", org: { status: "ACTIVE" } },
      include: { org: true },
    });
    return rows.map((m) => ({
      memberId: m.id,
      orgId: m.orgId,
      orgSlug: m.org.slug,
      orgName: m.org.name,
      orgIconUpdatedAt: m.org.iconUpdatedAt,
      orgRole: m.orgRole as OrgRole,
      requireMfa: m.org.requireMfa,
      platform: m.org.kind === "PLATFORM",
    }));
  }

  async membershipsOf(userId: string) {
    const rows = await this.db.orgMember.findMany({ where: { userId }, include: { org: true }, orderBy: { createdAt: "asc" } });
    return rows.map((m) => ({
      memberId: m.id,
      orgId: m.orgId,
      orgSlug: m.org.slug,
      orgName: m.org.name,
      orgIconUpdatedAt: m.org.iconUpdatedAt,
      platform: m.org.kind === "PLATFORM",
      orgRole: m.orgRole as OrgRole,
      status: m.status,
      orgStatus: m.org.status,
      since: m.createdAt,
    }));
  }

  // ---- entitlements (org <-> application)
  async listEntitlements(userId: string, orgId: string) {
    await this.assertCanRead(userId, orgId);
    const rows = await this.db.orgApplication.findMany({
      where: { orgId },
      select: {
        managed: true,
        suspendedAt: true,
        application: { select: { id: true, slug: true, name: true, clientId: true, iconUpdatedAt: true, provisioning: true } },
      },
      orderBy: { application: { name: "asc" } },
    });
    return rows.map(({ application: a, managed, suspendedAt }) => ({
      id: a.id,
      slug: a.slug,
      name: a.name,
      iconUrl: iconUrl(a),
      provisioning: a.provisioning,
      managed,
      suspendedByApp: suspendedAt !== null,
    }));
  }
  async setManaged(userId: string, orgId: string, applicationId: string, managed: boolean) {
    const facts = await this.actorFacts(userId, orgId);
    this.policy.assert(this.policy.manageEntitlements(facts));
    if (facts.targetIsPlatform) throw conflict("No application manages the platform organization");
    const l = await this.db.orgApplication.findUnique({
      where: { orgId_applicationId: { orgId, applicationId } },
      include: { application: { select: { provisioning: true } } },
    });
    if (!l) throw notFound("Application");
    if (managed && !l.application.provisioning) throw conflict("This application cannot manage organizations");
    await this.db.orgApplication.update({ where: { orgId_applicationId: { orgId, applicationId } }, data: { managed } });
  }
  async entitled(orgId: string, applicationId: string) {
    return !!(await this.db.orgApplication.findUnique({ where: { orgId_applicationId: { orgId, applicationId } } }));
  }
  async setEntitlement(userId: string, orgId: string, applicationId: string, on: boolean) {
    this.policy.assert(this.policy.manageEntitlements(await this.actorFacts(userId, orgId)));
    if (on)
      await this.db.orgApplication.upsert({
        where: { orgId_applicationId: { orgId, applicationId } },
        create: { orgId, applicationId },
        update: {},
      });
    else {
      // Aegis itself decides who may do what in the console: no org is ever cut off from it
      const app = await this.db.application.findUnique({ where: { id: applicationId }, select: { system: true } });
      if (app?.system) throw conflict("Every organization keeps the Aegis application");
      await this.db.orgApplication.deleteMany({ where: { orgId, applicationId } }); // cascades AppAccess
    }
  }
}
