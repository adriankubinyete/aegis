import { createHash, randomBytes } from "node:crypto";
import type { AuthorizationService, OrgGroupsService, OrgRole, PolicyService } from "../authorization";
import { AppError, badRequest, conflict, forbidden, notFound } from "../common/errors";
import { imageDataUrl } from "../common/images";
import { INVITE_TTL_MS } from "../common/invite-ttl";
import { afterCursor, cursorOf, orderOf, type PageQuery, toPage } from "../common/paging";
import type { CredentialsService } from "../credentials";
import type { Db, Invitation } from "../database";
import type { OrganizationsService } from "../organizations";
import type { UsersService } from "../users";
import type { InvitationsService, InviteState } from "./contract";

const sha = (s: string) => createHash("sha256").update(s).digest("hex");
const gone = () => new AppError(410, "invitation_invalid", "Invitation is invalid, expired or already used");

const MAX_LINKS = 10;

/** pending: not accepted, canceled or expired; expired: past its date and neither accepted nor canceled */
function stateWhere(state?: InviteState) {
  const now = new Date();
  if (state === "accepted") return { acceptedAt: { not: null } };
  if (state === "canceled") return { acceptedAt: null, revokedAt: { not: null } };
  if (state === "expired") return { acceptedAt: null, revokedAt: null, expiresAt: { lte: now } };
  if (state === "pending") return { acceptedAt: null, revokedAt: null, expiresAt: { gt: now } };
  return {};
}

export class PrismaInvitationsService implements InvitationsService {
  constructor(
    private db: Db,
    private d: {
      orgs: OrganizationsService;
      authz: AuthorizationService;
      groups: OrgGroupsService;
      users: UsersService;
      credentials: CredentialsService;
      policy: PolicyService;
    },
  ) {}

  async create(actorId: string, orgId: string, i: { email: string; orgRole: OrgRole; roleIds: string[]; groupIds: string[] }) {
    const { orgs, authz, policy } = this.d;
    const org = await orgs.mustGet(orgId);
    if (org.status !== "ACTIVE") throw new AppError(409, "conflict", "Organization is suspended");
    const facts = await orgs.actorFacts(actorId, orgId);
    policy.assert(policy.inviteMember(facts, i.orgRole));
    await orgs.assertGivesRoles(facts, [i.orgRole]);
    if (i.roleIds.length) await authz.checkInviteRoles(actorId, orgId, i.orgRole, i.roleIds);
    await this.d.groups.checkInvite(actorId, orgId, i.orgRole, i.groupIds);
    const inv = await this.db.invitation.create({
      data: {
        orgId,
        email: i.email,
        orgRole: i.orgRole,
        roleIds: i.roleIds,
        groupIds: i.groupIds,
        invitedById: actorId,
        expiresAt: new Date(Date.now() + INVITE_TTL_MS),
      },
    });
    return { inv, link: await this.addLink(inv.id), orgName: org.name };
  }
  /** past MAX_LINKS the oldest goes */
  private async addLink(invitationId: string) {
    const token = `aegis_inv_${randomBytes(32).toString("base64url")}`;
    const l = await this.db.invitationLink.create({
      data: { invitationId, tokenHash: sha(token), expiresAt: new Date(Date.now() + INVITE_TTL_MS) },
    });
    const old = await this.db.invitationLink.findMany({ where: { invitationId }, orderBy: { createdAt: "desc" }, skip: MAX_LINKS });
    if (old.length) await this.db.invitationLink.deleteMany({ where: { id: { in: old.map((o) => o.id) } } });
    return { id: l.id, token };
  }
  /** The invitation, when it still stands and the actor could have made it. */
  private async standing(actorId: string, orgId: string, id: string) {
    const { orgs, policy } = this.d;
    await orgs.assertCanRead(actorId, orgId); // another tenant: 404, not 403
    const inv = await this.db.invitation.findFirst({ where: { id, orgId } });
    if (!inv) throw notFound("Invitation");
    const facts = await orgs.actorFacts(actorId, orgId);
    policy.assert(policy.inviteMember(facts, inv.orgRole as OrgRole));
    await orgs.assertGivesRoles(facts, [inv.orgRole as OrgRole]);
    return this.open(inv);
  }
  private open<T extends { acceptedAt: Date | null; revokedAt: Date | null }>(inv: T) {
    if (inv.acceptedAt) throw conflict("The invitation was already accepted");
    if (inv.revokedAt) throw conflict("The invitation was canceled");
    return inv;
  }
  private async ofApp(appId: string, orgId: string, id: string) {
    const inv = await this.db.invitation.findFirst({ where: { id, orgId, applicationId: appId } });
    if (!inv) throw notFound("Invitation");
    return this.open(inv);
  }
  async newLinkForApp(appId: string, orgId: string, id: string) {
    await this.ofApp(appId, orgId, id);
    return this.renew(id, await this.d.orgs.mustGet(orgId));
  }
  async cancelForApp(appId: string, orgId: string, id: string) {
    await this.ofApp(appId, orgId, id);
    return this.revoke(id);
  }
  /** `actorId`: who answers for it from now on; links that somebody else may hold stop working */
  private async renew(id: string, org: { name: string; status: string }, actorId?: string) {
    if (org.status !== "ACTIVE") throw conflict("Organization is suspended");
    if (actorId) await this.db.invitationLink.deleteMany({ where: { invitationId: id, invitation: { NOT: { invitedById: actorId } } } });
    const inv = await this.db.invitation.update({
      where: { id },
      data: { expiresAt: new Date(Date.now() + INVITE_TTL_MS), ...(actorId ? { invitedById: actorId } : {}) },
    });
    return { inv, link: await this.addLink(id), orgName: org.name };
  }
  private async revoke(id: string) {
    const r = await this.db.invitation.updateMany({ where: { id, acceptedAt: null, revokedAt: null }, data: { revokedAt: new Date() } });
    if (r.count !== 1) throw conflict("The invitation is no longer pending"); // accepted in the meantime
    return this.mustGet(id);
  }
  async newLink(actorId: string, orgId: string, id: string) {
    const org = await this.d.orgs.mustGet(orgId);
    const old = await this.standing(actorId, orgId, id);
    // holding the link is holding its roles and groups: the same check as making the invitation
    if (old.roleIds.length) await this.d.authz.checkInviteRoles(actorId, orgId, old.orgRole as OrgRole, old.roleIds, true);
    await this.d.groups.checkInvite(actorId, orgId, old.orgRole as OrgRole, old.groupIds, true);
    return this.renew(id, org, old.applicationId ? undefined : actorId); // an application's invitation stays its own
  }
  async markEmailed(linkId: string) {
    const l = await this.db.invitationLink.update({ where: { id: linkId }, data: { emailed: true } });
    await this.db.invitation.update({ where: { id: l.invitationId }, data: { lastSentAt: new Date() } });
  }
  async cancel(actorId: string, orgId: string, id: string) {
    await this.standing(actorId, orgId, id);
    return this.revoke(id);
  }
  async cancelAllTo(email: string) {
    await this.db.invitation.updateMany({
      where: { email: { equals: email, mode: "insensitive" }, acceptedAt: null, revokedAt: null },
      data: { revokedAt: new Date() },
    });
  }

  async listAll(page: PageQuery & { orgId?: string; state?: InviteState }) {
    const where = {
      ...stateWhere(page.state),
      ...(page.orgId ? { orgId: page.orgId } : {}),
      ...(page.q ? { email: { contains: page.q, mode: "insensitive" as const } } : {}),
    };
    const [rows, total] = await Promise.all([
      this.db.invitation.findMany({
        where: { AND: [where, afterCursor("createdAt", "desc", cursorOf(page), (k) => new Date(k))] },
        orderBy: orderOf("createdAt", "desc"),
        include: { org: { select: { name: true } } },
        skip: page.offset,
        take: page.limit + 1,
      }),
      this.db.invitation.count({ where }),
    ]);
    const p = toPage(rows, page.limit, (i) => i.createdAt.toISOString(), total);
    return { ...p, items: p.items.map(({ org, ...i }) => ({ ...i, orgName: org.name })) };
  }

  async list(actorId: string, orgId: string, page: PageQuery & { state?: InviteState }) {
    const f = await this.d.orgs.assertCanRead(actorId, orgId);
    this.d.policy.assert(this.d.policy.readInvitations(f));
    const where = { orgId, ...stateWhere(page.state), ...(page.q ? { email: { contains: page.q, mode: "insensitive" as const } } : {}) };
    const [rows, total] = await Promise.all([
      this.db.invitation.findMany({
        where: { AND: [where, afterCursor("createdAt", "desc", cursorOf(page), (k) => new Date(k))] },
        orderBy: orderOf("createdAt", "desc"),
        skip: page.offset,
        take: page.limit + 1,
      }),
      this.db.invitation.count({ where }),
    ]);
    return toPage(rows, page.limit, (i) => i.createdAt.toISOString(), total);
  }

  /** The invitation behind a token, only while it can still be accepted. */
  private async live(token: string) {
    const link = await this.db.invitationLink.findUnique({ where: { tokenHash: sha(token) }, include: { invitation: true } });
    const inv = link?.invitation;
    const now = new Date();
    if (!link || !inv || inv.acceptedAt || inv.revokedAt || inv.expiresAt <= now || link.expiresAt <= now) throw gone();
    const org = await this.d.orgs.mustGet(inv.orgId);
    if (org.status !== "ACTIVE") throw gone();
    if (!(await this.stillBacked(inv))) throw gone();
    return { inv, org, emailed: link.emailed };
  }

  /** An invitation is worth what its author may do now: someone removed cannot come back through one made before. */
  private async stillBacked(inv: Invitation) {
    if (inv.applicationId)
      return !!(await this.db.orgApplication.count({
        where: { orgId: inv.orgId, applicationId: inv.applicationId, managed: true, application: { status: "ACTIVE", provisioning: true } },
      }));
    if (!inv.invitedById) return false;
    const { orgs, policy, authz } = this.d;
    const role = inv.orgRole as OrgRole;
    try {
      const facts = await orgs.actorFacts(inv.invitedById, inv.orgId);
      policy.assert(policy.inviteMember(facts, role));
      await orgs.assertGivesRoles(facts, [role]);
      if (inv.roleIds.length) await authz.checkInviteRoles(inv.invitedById, inv.orgId, role, inv.roleIds, true);
      await this.d.groups.checkInvite(inv.invitedById, inv.orgId, role, inv.groupIds, true);
      return true;
    } catch (e) {
      if (e instanceof AppError) return false;
      throw e;
    }
  }

  async preview(token: string, sessionUserId: string | null) {
    const { inv, org } = await this.live(token);
    const me = sessionUserId ? await this.d.users.mustGet(sessionUserId) : null;
    const user = await this.d.users.byEmail(inv.email);
    return {
      orgName: org.name,
      orgIcon: org.iconUpdatedAt ? imageDataUrl(await this.d.orgs.icon(org.id)) : null,
      email: inv.email,
      orgRole: inv.orgRole as OrgRole,
      hasAccount: user !== null,
      // no password yet: the person cannot sign in to accept. Only an activation link (never this one, which whoever
      // invited may hold) lets them in.
      needsActivation: user !== null && !(await this.d.credentials.activated(user.id)),
      signedInAs: me?.email ?? null,
      fromApp: inv.applicationId !== null,
    };
  }

  /** `sessionUserId`: the signed-in user, required when the invited email already has an account. */
  async accept(token: string, body: { name?: string; password?: string }, sessionUserId: string | null) {
    const { users, orgs, credentials, authz } = this.d;
    const { inv, emailed } = await this.live(token);

    let user = await users.byEmail(inv.email);
    if (user) {
      if (sessionUserId !== user.id) throw new AppError(401, "unauthorized", `Sign in as ${inv.email} to accept this invitation`);
      if (user.status !== "ACTIVE") throw forbidden();
    } else if (!body.name || !body.password) throw badRequest("name and password are required for a new account");

    // single use: only one caller wins the claim
    const claimed = await this.db.invitation.updateMany({
      where: { id: inv.id, acceptedAt: null, revokedAt: null, expiresAt: { gt: new Date() } },
      data: { acceptedAt: new Date() },
    });
    if (claimed.count !== 1) throw gone();

    if (!user) {
      user = await users.create({ email: inv.email, name: body.name! });
      await credentials.setPassword(user.id, body.password!);
    }
    if (emailed) await users.markEmailVerified(user.id);
    const member =
      (await orgs.getMember(inv.orgId, user.id)) ?? (await orgs.addMember(inv.orgId, user.id, inv.orgRole as OrgRole, inv.applicationId));
    await authz.grantApproved(inv.orgId, member.id, inv.roleIds, inv.applicationId);
    await this.d.groups.joinApproved(inv.orgId, member.id, inv.groupIds);
    return { orgId: inv.orgId, userId: user.id, inviteId: inv.id };
  }
  async mustGet(id: string) {
    return (
      (await this.db.invitation.findUnique({ where: { id } })) ??
      (() => {
        throw notFound("Invitation");
      })()
    );
  }
}
