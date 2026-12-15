import { createHash, randomBytes } from "node:crypto";
import type { AuthorizationService, OrgRole, PolicyService } from "../authorization";
import { AppError, badRequest, forbidden, notFound } from "../common/errors";
import { afterCursor, cursorOf, orderOf, type PageQuery, toPage } from "../common/paging";
import type { CredentialsService } from "../credentials";
import type { Db } from "../database";
import type { OrganizationsService } from "../organizations";
import type { UsersService } from "../users";
import type { InvitationsService } from "./contract";

const sha = (s: string) => createHash("sha256").update(s).digest("hex");
const TTL_MS = 7 * 24 * 3600 * 1000;
const gone = () => new AppError(410, "invitation_invalid", "Invitation is invalid, expired or already used");

/** pending: not accepted and not expired; accepted; expired: not accepted and past its date */
function stateWhere(state?: "pending" | "accepted" | "expired") {
  const now = new Date();
  if (state === "accepted") return { acceptedAt: { not: null } };
  if (state === "expired") return { acceptedAt: null, expiresAt: { lte: now } };
  if (state === "pending") return { acceptedAt: null, expiresAt: { gt: now } };
  return {};
}

export class PrismaInvitationsService implements InvitationsService {
  constructor(
    private db: Db,
    private d: {
      orgs: OrganizationsService;
      authz: AuthorizationService;
      users: UsersService;
      credentials: CredentialsService;
      policy: PolicyService;
    },
  ) {}

  async create(actorId: string, orgId: string, i: { email: string; orgRole: OrgRole; roleIds: string[] }) {
    const { orgs, authz, policy } = this.d;
    const org = await orgs.mustGet(orgId);
    if (org.status !== "ACTIVE") throw new AppError(409, "conflict", "Organization is suspended");
    const facts = await orgs.actorFacts(actorId, orgId);
    policy.assert(policy.inviteMember(facts, i.orgRole));
    await orgs.assertGivesRoles(facts, [i.orgRole]);
    if (i.roleIds.length) await authz.checkInviteRoles(actorId, orgId, i.orgRole, i.roleIds);
    const token = `aegis_inv_${randomBytes(32).toString("base64url")}`;
    const inv = await this.db.invitation.create({
      data: {
        orgId,
        email: i.email,
        orgRole: i.orgRole,
        roleIds: i.roleIds,
        tokenHash: sha(token),
        invitedById: actorId,
        expiresAt: new Date(Date.now() + TTL_MS),
      },
    });
    return { inv, token, orgName: org.name };
  }

  async listAll(page: PageQuery & { orgId?: string; state?: "pending" | "accepted" | "expired" }) {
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

  async list(actorId: string, orgId: string, page: PageQuery & { state?: "pending" | "accepted" | "expired" }) {
    const f = await this.d.orgs.assertCanRead(actorId, orgId);
    if (!this.d.policy.isStaff(f) && f.orgRole === "MEMBER") throw forbidden();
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
    const inv = await this.db.invitation.findUnique({ where: { tokenHash: sha(token) } });
    if (!inv || inv.acceptedAt || inv.expiresAt <= new Date()) throw gone();
    const org = await this.d.orgs.mustGet(inv.orgId);
    if (org.status !== "ACTIVE") throw gone();
    return { inv, org };
  }

  async preview(token: string, sessionUserId: string | null) {
    const { inv, org } = await this.live(token);
    const me = sessionUserId ? await this.d.users.mustGet(sessionUserId) : null;
    return {
      orgName: org.name,
      email: inv.email,
      orgRole: inv.orgRole as OrgRole,
      hasAccount: (await this.d.users.byEmail(inv.email)) !== null,
      signedInAs: me?.email ?? null,
    };
  }

  /** `sessionUserId`: the signed-in user, required when the invited email already has an account. */
  async accept(token: string, body: { name?: string; password?: string }, sessionUserId: string | null) {
    const { users, orgs, credentials, authz } = this.d;
    const { inv } = await this.live(token);

    let user = await users.byEmail(inv.email);
    if (user) {
      if (sessionUserId !== user.id) throw new AppError(401, "unauthorized", `Sign in as ${inv.email} to accept this invitation`);
      if (user.status !== "ACTIVE") throw forbidden();
    } else if (!body.name || !body.password) throw badRequest("name and password are required for a new account");

    // single use: only one caller wins the claim
    const claimed = await this.db.invitation.updateMany({
      where: { id: inv.id, acceptedAt: null, expiresAt: { gt: new Date() } },
      data: { acceptedAt: new Date() },
    });
    if (claimed.count !== 1) throw gone();

    if (!user) {
      user = await users.create({ email: inv.email, name: body.name! });
      await credentials.setPassword(user.id, body.password!);
    }
    const member = (await orgs.getMember(inv.orgId, user.id)) ?? (await orgs.addMember(inv.orgId, user.id, inv.orgRole as OrgRole));
    await authz.grantApproved(inv.orgId, member.id, inv.roleIds);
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
