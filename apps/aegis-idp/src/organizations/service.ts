import type { OrgRole, PolicyActor, PolicyService } from "../authorization";
import { type Cache, cached } from "../common/cache";
import { conflict, notFound } from "../common/errors";
import { isUniqueViolation } from "../common/guards";
import type { Db } from "../database";
import type { OrganizationsService } from "./contract";

type Status = "ACTIVE" | "SUSPENDED";
export const memberView = (m: {
  id: string;
  orgId: string;
  userId: string;
  orgRole: OrgRole;
  status: Status;
  user: { email: string; name: string };
}) => ({ id: m.id, orgId: m.orgId, userId: m.userId, email: m.user.email, name: m.user.name, orgRole: m.orgRole, status: m.status });
const withUser = { user: { select: { email: true, name: true } } } as const;

const platformKey = (userId: string) => `orgs:platform-role:${userId}`;

export class PrismaOrganizationsService implements OrganizationsService {
  constructor(
    private db: Db,
    private policy: PolicyService,
    private cache: Cache,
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
    };
  }
  async actorFacts(userId: string, orgId: string) {
    return this.facts(userId, await this.mustGet(orgId));
  }
  /** Facts for platform-wide actions (no target org). */
  async platformFacts(userId: string): Promise<PolicyActor> {
    const m = await this.db.orgMember.findFirst({
      where: { userId, status: "ACTIVE", org: { kind: "PLATFORM", status: "ACTIVE" }, user: { status: "ACTIVE" } },
    });
    return { platformRole: m?.orgRole ?? null, orgRole: null, targetIsPlatform: false };
  }
  /** The gates' hot path. Only a platform role is cached, never "none": joining or reactivation counts at once. Member
   *  writes below forget the key; a suspended user's stale role is harmless (suspension revokes every session). */
  private platformRole(userId: string) {
    return cached(this.cache, platformKey(userId), async () => (await this.platformFacts(userId)).platformRole);
  }
  async isStaff(userId: string) {
    return this.policy.isStaff({ platformRole: await this.platformRole(userId), orgRole: null, targetIsPlatform: false });
  }
  /** Any active role in the PLATFORM org (MEMBER included): these users need a second factor. */
  async isPlatformMember(userId: string) {
    return (await this.platformRole(userId)) !== null;
  }
  /** Reads: staff or active member, else 404 (don't reveal other tenants). */
  async assertCanRead(userId: string, orgId: string) {
    const f = await this.actorFacts(userId, orgId);
    if (!this.policy.isStaff(f) && !f.orgRole) throw notFound("Organization");
    return f;
  }

  // ---- orgs
  async create(userId: string, i: { slug: string; name: string }) {
    this.policy.assert(this.policy.createOrg(await this.platformFacts(userId)));
    try {
      return await this.db.organization.create({ data: { ...i, kind: "CLIENT" } });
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
  async list(userId: string) {
    if (await this.isStaff(userId)) return this.db.organization.findMany({ orderBy: { slug: "asc" } });
    return this.db.organization.findMany({ where: { members: { some: { userId, status: "ACTIVE" } } }, orderBy: { slug: "asc" } });
  }
  async update(userId: string, orgId: string, data: { name?: string; requireMfa?: boolean }) {
    this.policy.assert(this.policy.updateOrg(await this.actorFacts(userId, orgId)));
    return this.db.organization.update({ where: { id: orgId }, data });
  }
  async setStatus(userId: string, orgId: string, status: Status) {
    this.policy.assert(this.policy.suspendOrg(await this.actorFacts(userId, orgId)));
    const org = await this.mustGet(orgId);
    if (org.kind === "PLATFORM" && status === "SUSPENDED") throw conflict("The platform organization cannot be suspended");
    return this.db.organization.update({ where: { id: orgId }, data: { status } });
  }

  // ---- members
  async listMembers(userId: string, orgId: string) {
    await this.assertCanRead(userId, orgId);
    const [members, grants] = await Promise.all([
      this.db.orgMember.findMany({ where: { orgId }, include: withUser, orderBy: { createdAt: "asc" } }),
      this.db.appAccessPermission.findMany({ where: { access: { orgId } }, select: { access: { select: { orgMemberId: true } } } }),
    ]);
    const custom = new Set(grants.map((g) => g.access.orgMemberId));
    return members.map((m) => ({ ...memberView(m), customAccess: custom.has(m.id) }));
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
  async changeRole(userId: string, orgId: string, memberId: string, next: OrgRole) {
    const f = await this.actorFacts(userId, orgId);
    const r = await this.locked(orgId, async (tx) => {
      const { m, t } = await this.target(tx, orgId, memberId);
      this.policy.assert(this.policy.changeOrgRole(f, t, next));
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
  async addMember(orgId: string, userId: string, orgRole: OrgRole) {
    try {
      const m = await this.db.orgMember.create({ data: { orgId, userId, orgRole } });
      await this.cache.del(platformKey(userId));
      return m;
    } catch (e) {
      throw isUniqueViolation(e) ? conflict("Already a member") : e;
    }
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
      orgRole: m.orgRole as OrgRole,
      requireMfa: m.org.requireMfa,
      platform: m.org.kind === "PLATFORM",
    }));
  }

  // ---- entitlements (org <-> application)
  async listEntitlements(userId: string, orgId: string) {
    await this.assertCanRead(userId, orgId);
    return (await this.db.orgApplication.findMany({ where: { orgId } })).map((e) => e.applicationId);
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
    else await this.db.orgApplication.deleteMany({ where: { orgId, applicationId } }); // cascades AppAccess
  }
}
