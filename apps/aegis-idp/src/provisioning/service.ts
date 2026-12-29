import { randomBytes } from "node:crypto";
import { opensApp } from "../common/app-access";
import { conflict, forbidden, notFound, unprocessable } from "../common/errors";
import { isUniqueViolation } from "../common/guards";
import { pictureUrl } from "../common/images";
import { INVITE_TTL_MS } from "../common/invite-ttl";
import { afterCursor, cursorOf, orderOf, toPage } from "../common/paging";
import type { Application, Db } from "../database";
import type { InvitationsService } from "../invitations";
import type { AddResult, AppMember, AppOrg, PageArgs, ProvisioningService } from "./contract";

type Tx = Parameters<Parameters<Db["$transaction"]>[0]>[0];
const contains = (q: string) => ({ contains: q, mode: "insensitive" as const });

/** "Acme Ltda" -> acme-ltda-x7k2p: readable, and free of collisions without a lookup */
function slugFor(name: string) {
  const base = name
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^[^a-z]+|-+$/g, "")
    .slice(0, 40);
  return `${base || "org"}-${randomBytes(4).toString("hex")}`;
}

export class PrismaProvisioningService implements ProvisioningService {
  constructor(
    private db: Db,
    private d: { invitations: InvitationsService; issuer: string },
  ) {}

  // ---- the boundary: an org this application manages, or a 404
  private async managed(app: Application, orgId: string) {
    const link = await this.db.orgApplication.findFirst({
      where: { applicationId: app.id, orgId, managed: true },
      include: { org: true },
    });
    if (!link) throw notFound("Organization");
    return link;
  }
  private orgView = (app: Application, l: Awaited<ReturnType<PrismaProvisioningService["managed"]>>): AppOrg => ({
    id: l.orgId,
    slug: l.org.slug,
    name: l.org.name,
    external_ref: l.externalRef,
    active: l.suspendedAt === null,
    blocked: l.org.status !== "ACTIVE",
    created_by_app: l.org.createdByAppId === app.id,
  });
  /** Role names of this application to ids; another application's role is unknown. */
  private async roleIds(app: Application, names: string[]) {
    if (app.kind === "INTEGRATED") return [];
    const wanted = [...new Set(names)];
    const rows = await this.db.role.findMany({ where: { applicationId: app.id, name: { in: wanted } } });
    if (rows.length !== wanted.length) throw unprocessable("Unknown role or role of another application");
    return rows.map((r) => r.id);
  }

  async roles(app: Application) {
    if (app.kind === "INTEGRATED") return [];
    const rows = await this.db.role.findMany({
      where: { applicationId: app.id },
      include: { permissions: { include: { permission: true } } },
      orderBy: { name: "asc" },
    });
    return rows.map((r) => ({
      name: r.name,
      permissions: r.permissions.map((p) => `${app.slug}:${p.permission.resource}:${p.permission.action}`).sort(),
    }));
  }
  async assertOnBehalf(app: Application, userId: string) {
    const n = await this.db.orgMember.count({ where: { userId, ...opensApp(app.id) } });
    if (!n) throw unprocessable("The person acted for has no access to this application");
  }

  // ---- organizations
  async listOrgs(app: Application, page: PageArgs & { external_ref?: string }) {
    const where = {
      apps: { some: { applicationId: app.id, managed: true, ...(page.external_ref ? { externalRef: page.external_ref } : {}) } },
      ...(page.q ? { OR: [{ name: contains(page.q) }, { slug: contains(page.q) }] } : {}),
    };
    const [rows, total] = await Promise.all([
      this.db.organization.findMany({
        where: { AND: [where, afterCursor("createdAt", "asc", cursorOf(page), (k) => new Date(k))] },
        include: { apps: { where: { applicationId: app.id } } },
        orderBy: orderOf("createdAt", "asc"),
        skip: page.offset,
        take: page.limit + 1,
      }),
      this.db.organization.count({ where }),
    ]);
    const p = toPage(rows, page.limit, (o) => o.createdAt.toISOString(), total);
    return {
      items: p.items.map(({ apps, ...org }) => this.orgView(app, { ...apps[0]!, org })),
      next_cursor: p.nextCursor,
      total: p.total,
    };
  }
  async getOrg(app: Application, orgId: string) {
    return this.orgView(app, await this.managed(app, orgId));
  }
  private async byRef(app: Application, externalRef: string) {
    const l = await this.db.orgApplication.findUnique({
      where: { applicationId_externalRef: { applicationId: app.id, externalRef } },
      include: { org: true },
    });
    if (l && !l.managed) throw conflict("This external_ref belongs to an organization the application no longer manages");
    return l && { org: this.orgView(app, l), created: false };
  }
  async createOrg(app: Application, i: { name: string; slug?: string; external_ref: string }) {
    const found = await this.byRef(app, i.external_ref);
    if (found) return found;
    try {
      const org = await this.db.organization.create({
        data: {
          name: i.name,
          slug: i.slug ?? slugFor(i.name),
          createdByAppId: app.id,
          apps: { create: { applicationId: app.id, managed: true, externalRef: i.external_ref } },
        },
      });
      return { org: await this.getOrg(app, org.id), created: true };
    } catch (e) {
      if (!isUniqueViolation(e)) throw e;
      const twin = await this.byRef(app, i.external_ref); // the same call, a moment earlier
      if (twin) return twin;
      throw conflict("Organization slug already exists");
    }
  }
  async updateOrg(app: Application, orgId: string, i: { name?: string; active?: boolean }) {
    const l = await this.managed(app, orgId);
    if (i.name !== undefined && l.org.createdByAppId !== app.id) throw forbidden("Only an organization this application created");
    await this.db.$transaction(async (tx) => {
      if (i.name !== undefined) await tx.organization.update({ where: { id: orgId }, data: { name: i.name } });
      if (i.active !== undefined)
        await tx.orgApplication.update({
          where: { orgId_applicationId: { orgId, applicationId: app.id } },
          data: { suspendedAt: i.active ? null : (l.suspendedAt ?? new Date()) },
        });
    });
    return this.getOrg(app, orgId);
  }

  // ---- members: only people with access to this application, given to them or by an access group of the company
  private members(app: Application, orgId: string, where: object, page: { skip?: number; take?: number } = {}) {
    return this.db.orgMember.findMany({
      where: { AND: [{ orgId, ...opensApp(app.id) }, where] },
      include: {
        user: {
          include: { password: { select: { userId: true } }, federated: { select: { id: true } }, avatar: { select: { key: true } } },
        },
        access: { where: { applicationId: app.id }, include: { roles: { include: { role: { select: { id: true, name: true } } } } } },
        suspensions: { where: { applicationId: app.id } },
        groups: {
          where: { group: { apps: { some: { applicationId: app.id } } } },
          include: {
            group: {
              include: {
                apps: { where: { applicationId: app.id }, include: { roles: { include: { role: { select: { id: true, name: true } } } } } },
              },
            },
          },
        },
      },
      orderBy: orderOf("createdAt", "asc"),
      ...page,
    });
  }
  private groupRoles = (m: Awaited<ReturnType<PrismaProvisioningService["members"]>>[number]) =>
    m.groups.flatMap((g) => g.group.apps.flatMap((a) => a.roles.map((r) => r.role)));
  private memberView = (app: Application, m: Awaited<ReturnType<PrismaProvisioningService["members"]>>[number]): AppMember => ({
    user_id: m.userId,
    email: m.user.email,
    name: m.user.name,
    picture: m.user.avatar && pictureUrl(this.d.issuer, m.user.avatar.key),
    roles:
      app.kind === "INTEGRATED"
        ? []
        : [...new Set([...(m.access[0]?.roles ?? []).map((r) => r.role), ...this.groupRoles(m)].map((r) => r.name))].sort(),
    active: !m.suspensions.length,
    blocked: m.status !== "ACTIVE" || m.user.status !== "ACTIVE",
    activated: m.user.password !== null || m.user.federated.length > 0 || m.user.kind === "SERVICE",
  });
  private async member(app: Application, orgId: string, userId: string) {
    const [m] = await this.members(app, orgId, { userId });
    if (!m) throw notFound("Member");
    return m;
  }
  async listMembers(app: Application, orgId: string, page: PageArgs) {
    await this.managed(app, orgId);
    const where = page.q ? { user: { OR: [{ email: contains(page.q) }, { name: contains(page.q) }] } } : {};
    const [rows, total] = await Promise.all([
      this.members(
        app,
        orgId,
        { AND: [where, afterCursor("createdAt", "asc", cursorOf(page), (k) => new Date(k))] },
        {
          skip: page.offset,
          take: page.limit + 1,
        },
      ),
      this.db.orgMember.count({ where: { AND: [{ orgId, ...opensApp(app.id) }, where] } }),
    ]);
    const p = toPage(rows, page.limit, (m) => m.createdAt.toISOString(), total);
    return { items: p.items.map((m) => this.memberView(app, m)), next_cursor: p.nextCursor, total: p.total };
  }

  private async giveAccess(tx: Tx, app: Application, orgId: string, orgMemberId: string, roleIds: string[]) {
    await tx.appAccess.create({
      data: { orgMemberId, orgId, applicationId: app.id, roles: { create: roleIds.map((roleId) => ({ roleId })) } },
    });
  }
  async addMember(app: Application, orgId: string, i: { email: string; name: string; roles: string[] }): Promise<AddResult> {
    const { org } = await this.managed(app, orgId);
    if (org.status !== "ACTIVE") throw conflict("Organization is suspended");
    const roleIds = await this.roleIds(app, i.roles);
    const run = () =>
      this.db.$transaction(async (tx) => {
        // one request at a time per email: a repeated call finds what the first one made
        await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${`aegis:person:${i.email}`}, 0))`;
        const user = await tx.user.findUnique({ where: { email: i.email } });
        if (!user) {
          const made = await tx.user.create({ data: { kind: "HUMAN", email: i.email, name: i.name, createdByAppId: app.id } });
          const m = await tx.orgMember.create({ data: { orgId, userId: made.id, orgRole: "MEMBER", createdByAppId: app.id } });
          await this.giveAccess(tx, app, orgId, m.id, roleIds);
          return { status: "created" as const, userId: made.id };
        }
        const m = await tx.orgMember.findUnique({
          where: { orgId_userId: { orgId, userId: user.id } },
        });
        if (!m) return { status: "invited" as const, ...(await this.invite(tx, app, orgId, i.email, roleIds)) };
        // already in, also through a group of the company: nothing changes
        const inside = (await tx.orgMember.count({ where: { id: m.id, ...opensApp(app.id) } })) > 0;
        if (!inside) await this.giveAccess(tx, app, orgId, m.id, roleIds);
        return { status: "member" as const, userId: user.id, changed: !inside };
      });
    const r = await run().catch((e) => {
      if (isUniqueViolation(e)) return run(); // staff made the same account at that moment: now it is there
      throw e;
    });
    if (r.status === "invited") {
      const link = r.fresh ? (await this.d.invitations.newLinkForApp(app.id, orgId, r.invitationId)).link : null;
      return { status: "invited", invitationId: r.invitationId, email: i.email, orgName: org.name, link };
    }
    const m = await this.member(app, orgId, r.userId);
    return r.status === "created"
      ? { status: "created", member: this.memberView(app, m), memberId: m.id }
      : { status: "member", member: this.memberView(app, m), memberId: m.id, changed: r.changed };
  }
  /** Someone with an account is asked, never added. An invitation of this application still open is used again. */
  private async invite(tx: Tx, app: Application, orgId: string, email: string, roleIds: string[]) {
    const open = await tx.invitation.findFirst({
      where: { orgId, email, applicationId: app.id, acceptedAt: null, revokedAt: null, expiresAt: { gt: new Date() } },
    });
    if (open) return { invitationId: open.id, fresh: false };
    const inv = await tx.invitation.create({
      data: { orgId, email, orgRole: "MEMBER", roleIds, applicationId: app.id, expiresAt: new Date(Date.now() + INVITE_TTL_MS) },
    });
    return { invitationId: inv.id, fresh: true };
  }

  async updateMember(app: Application, orgId: string, userId: string, i: { roles?: string[]; active?: boolean }) {
    await this.managed(app, orgId);
    const old = await this.member(app, orgId, userId);
    const before = this.memberView(app, old);
    const roleIds = app.kind === "INTEGRATED" ? undefined : i.roles && (await this.roleIds(app, i.roles));
    const access = old.access[0];
    const fromGroups = new Set(this.groupRoles(old).map((r) => r.id));
    if (roleIds && [...fromGroups].some((r) => !roleIds.includes(r)))
      throw conflict("An access group of the organization gives a role the application tried to take away");
    await this.db.$transaction(async (tx) => {
      if (roleIds) {
        // what a group already gives is not written on the person: it must go when they leave the group
        const own = roleIds.filter((id) => !fromGroups.has(id) || access?.roles.some((r) => r.roleId === id));
        if (!access && own.length) await this.giveAccess(tx, app, orgId, old.id, own);
        if (access) {
          await tx.appAccessRole.deleteMany({ where: { appAccessId: access.id, roleId: { notIn: own } } });
          await tx.appAccessRole.createMany({
            data: own.map((roleId) => ({ appAccessId: access.id, roleId, applicationId: app.id })),
            skipDuplicates: true,
          });
        }
      }
      const key = { orgMemberId: old.id, applicationId: app.id };
      if (i.active === false) await tx.appSuspension.createMany({ data: [{ ...key, orgId }], skipDuplicates: true });
      if (i.active === true) await tx.appSuspension.deleteMany({ where: key });
    });
    const m = await this.member(app, orgId, userId);
    const member = this.memberView(app, m);
    return {
      member,
      memberId: m.id,
      added: member.roles.filter((r) => !before.roles.includes(r)),
      removed: before.roles.filter((r) => !member.roles.includes(r)),
    };
  }
  async removeMember(app: Application, orgId: string, userId: string) {
    await this.managed(app, orgId);
    const m = await this.member(app, orgId, userId);
    if (m.groups.length) throw conflict("The access comes from an access group of the organization; suspend the person instead");
    const leftOrg = await this.db.$transaction(async (tx) => {
      await tx.appAccess.deleteMany({ where: { orgMemberId: m.id, applicationId: app.id } });
      await tx.appSuspension.deleteMany({ where: { orgMemberId: m.id, applicationId: app.id } });
      // only a plain membership this application made, that no other application uses
      const gone = await tx.orgMember.deleteMany({
        where: {
          id: m.id,
          createdByAppId: app.id,
          orgRole: "MEMBER",
          access: { none: {} },
          groups: { none: {} },
          org: { apps: { none: { everyone: true } } },
        },
      });
      return gone.count === 1;
    });
    return { memberId: m.id, email: m.user.email, leftOrg };
  }
  async assertMayActivate(app: Application, orgId: string, userId: string) {
    await this.managed(app, orgId);
    const m = await this.member(app, orgId, userId);
    // null (a person added them) has to be asked for: SQL's NOT skips it
    const elsewhere = await this.db.orgMember.count({
      where: { userId, OR: [{ createdByAppId: null }, { createdByAppId: { not: app.id } }] },
    });
    // whoever opens the link owns the account: never one that others count on
    if (m.user.createdByAppId !== app.id || m.user.password || m.user.federated.length || elsewhere)
      throw conflict("Only an account this application created and nobody activated");
    return { email: m.user.email };
  }
}
