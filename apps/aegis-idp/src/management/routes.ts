import type { FastifyRequest } from "fastify";
import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import { z } from "zod";
import type { AuditService } from "../audit";
import type { AuthService } from "../auth";
import type { AegisPermissionsService, PolicyService } from "../authorization";
import { actorOf } from "../common/auth";
import { AppError } from "../common/errors";
import type { Guards } from "../common/guards";
import { op } from "../common/openapi";
import { idParam, okSchema, uuid } from "../common/schemas";
import type { InvitationsService } from "../invitations";
import type { OidcService } from "../oidc";
import type { OrganizationsService } from "../organizations";
import type { SettingsService } from "../settings";
import { settingsRoutes } from "../settings";
import { type UsersService, userDto } from "../users";
import type { WebhooksService } from "../webhooks";
import { type AccountDeps, accountRoutes } from "./accounts";
import { imageRoutes } from "./images";
import { meRoutes } from "./me";
import { isSeed, type UserPageDeps, userPageRoutes } from "./user-page";

type Deps = UserPageDeps &
  AccountDeps & {
    policy: PolicyService;
    aegisPerms: AegisPermissionsService;
    users: UsersService;
    orgs: OrganizationsService;
    invitations: InvitationsService;
    auth: AuthService;
    oidc: OidcService;
    audit: AuditService;
    webhooks: WebhooksService;
    /** removes the chosen factors of the user (every passkey, the authenticator app, the recovery codes) */
    clearFactors: (userId: string, which: readonly Factor[]) => Promise<void>;
    /** readiness checks with their error text (staff only: it can name hosts and users) */
    health: () => Promise<{ ok: boolean; checks: Record<string, { ok: boolean; ms: number; error?: string }> }>;
    settings: SettingsService;
    /** production: outside addresses only (webhooks/target.ts) */
    production: boolean;
  };
const memberParams = z.object({ id: uuid, memberId: uuid });
const FACTORS = ["passkeys", "totp", "recovery", "google"] as const;
type Factor = (typeof FACTORS)[number];
const resetBody = z
  .object({ factors: z.array(z.enum(FACTORS)).min(1).max(4).optional().describe("which factors to clear; all of them when omitted") })
  .nullish(); // no body (or null): every factor

type App = Parameters<FastifyPluginAsyncZod>[0];
const SUSPENSIONS = [
  ["suspend", "SUSPENDED"],
  ["unsuspend", "ACTIVE"],
] as const;
type Path = (typeof SUSPENSIONS)[number][0];
type Status = (typeof SUSPENSIONS)[number][1];

/** Suspend / unsuspend a user globally: also revokes their sessions and refresh families. */
function userSuspension(app: App, d: Deps, g: Guards, path: Path, status: Status) {
  const { policy, users, orgs, aegisPerms, auth, oidc, audit } = d;
  const sus = status === "SUSPENDED";
  app.post(
    `/admin/users/:id/${path}`,
    {
      preHandler: g.can("users:suspend"),
      schema: op(
        {
          tag: "Users",
          summary: sus ? "Suspend a user" : "Unsuspend a user",
          description: sus
            ? "Globally disables the account in every organization. `409` for the bootstrap account (`SEED_OWNER_LOGIN`)."
            : "Re-enables a suspended account. Revoked sessions and tokens are not restored.",
          who: "users:suspend. People with access to Aegis can only be touched by someone with full access. You cannot suspend yourself.",
          effects: sus ? "Revokes all browser sessions and all refresh-token families of the user; access tokens die by TTL." : undefined,
          audit: `user.${path}`,
          errors: [404, 409],
        },
        { params: idParam, response: { 200: okSchema } },
      ),
    },
    async (req) => {
      const actor = actorOf(req);
      if (sus && req.params.id === actor.userId) throw new AppError(409, "conflict", "You cannot suspend yourself");
      const target = await users.mustGet(req.params.id);
      policy.assert(policy.suspendUser(await orgs.platformFacts(actor.userId), await aegisPerms.hasAccess(req.params.id)));
      if (sus && isSeed(d, target.email)) throw new AppError(409, "conflict", "The bootstrap account cannot be suspended");
      await users.setStatus(req.params.id, status);
      if (sus) await Promise.all([auth.revokeUserSessions(req.params.id), oidc.revoke({ userId: req.params.id })]);
      await audit.recordFrom(req, { action: `user.${path}`, targetType: "user", targetId: req.params.id });
      return { ok: true as const };
    },
  );
}

/** A user who lost every factor (recovery codes included): staff clear them so the user can enroll again. */
function factorReset(app: App, d: Deps, g: Guards) {
  const { policy, users, orgs, aegisPerms, auth, oidc, audit, clearFactors } = d;
  app.post(
    "/admin/users/:id/reset-factors",
    {
      preHandler: g.can("users.factors:reset"),
      schema: op(
        {
          tag: "Users",
          summary: "Reset a user's second factors",
          description:
            "Deletes the chosen factors (`factors`: `passkeys`, `totp`, `recovery`, `google`), or all of them when the body is empty: the user's passkeys, authenticator app, recovery codes and the connection to a Google account. The user then signs in with the password and enrolls a new factor at `/login/stepup` (only when something demands one; trust on first use). Confirm the person's identity out of band first: whoever holds the password enrolls next.",
          who: "users.factors:reset. People with access to Aegis can only be reset by someone with full access. Not yourself: use the Security page.",
          effects: "Revokes all browser sessions and all refresh-token families of the user; access tokens die by TTL.",
          audit: "user.factors_reset (which factors)",
          errors: [404, 409],
        },
        { params: idParam, body: resetBody, response: { 200: okSchema } },
      ),
    },
    async (req) => {
      const actor = actorOf(req);
      if (req.params.id === actor.userId) throw new AppError(409, "conflict", "You cannot reset your own factors");
      await users.mustGet(req.params.id);
      policy.assert(policy.resetFactors(await orgs.platformFacts(actor.userId), await aegisPerms.hasAccess(req.params.id)));
      const which = [...new Set(req.body?.factors ?? FACTORS)];
      await clearFactors(req.params.id, which);
      await Promise.all([
        auth.revokeUserSessions(req.params.id),
        oidc.revoke({ userId: req.params.id }),
        d.webhooks.signedOut(req.params.id),
      ]);
      await audit.recordFrom(req, {
        action: "user.factors_reset",
        targetType: "user",
        targetId: req.params.id,
        metadata: { factors: which },
      });
      return { ok: true as const };
    },
  );
}

/** Change someone's name (the profile's own route, PATCH /me, is for yourself). */
function userRename(app: App, d: Deps, g: Guards) {
  const { policy, users, orgs, aegisPerms, audit } = d;
  app.patch(
    "/admin/users/:id",
    {
      preHandler: g.can("users:update"),
      schema: op(
        {
          tag: "Users",
          summary: "Change a user's name",
          description: "The name people and applications see. Applications get the new one at the next sign-in or token refresh.",
          who: "users:update. People with access to Aegis can only be renamed by someone with full access.",
          audit: "user.update (the name before and after)",
          errors: [400, 404],
        },
        { params: idParam, body: z.object({ name: z.string().trim().min(1).max(120) }), response: { 200: userDto } },
      ),
    },
    async (req) => {
      const was = (await users.mustGet(req.params.id)).name;
      policy.assert(policy.renameUser(await orgs.platformFacts(actorOf(req).userId), await aegisPerms.hasAccess(req.params.id)));
      const u = await users.rename(req.params.id, req.body.name);
      await audit.recordFrom(req, { action: "user.update", targetType: "user", targetId: u.id, metadata: { from: was, to: u.name } });
      return u;
    },
  );
}

/** Staff vouch for an address they know is right (tests, accounts made by hand): no link has to reach it. */
function emailVerify(app: App, d: Deps, g: Guards) {
  const { policy, users, orgs, aegisPerms, audit } = d;
  app.post(
    "/admin/users/:id/verify-email",
    {
      preHandler: g.can("users:update"),
      schema: op(
        {
          tag: "Users",
          summary: "Mark a user's email as verified",
          description:
            "Sets `emailVerifiedAt` without a link: applications then get `email_verified: true`. Nothing changes when it is verified already.",
          who: "users:update. People with access to Aegis can only be changed by someone with full access.",
          audit: "user.email_verified",
          errors: [404, 409],
        },
        { params: idParam, response: { 200: okSchema } },
      ),
    },
    async (req) => {
      const u = await users.mustGet(req.params.id);
      if (!u.email.includes("@")) throw new AppError(409, "conflict", "This account has a login name, not an email");
      policy.assert(policy.renameUser(await orgs.platformFacts(actorOf(req).userId), await aegisPerms.hasAccess(req.params.id)));
      if (u.emailVerifiedAt) return { ok: true as const };
      await users.markEmailVerified(u.id);
      await audit.recordFrom(req, { action: "user.email_verified", targetType: "user", targetId: u.id });
      return { ok: true as const };
    },
  );
}

/** Delete an account for good. The audit keeps its id, email and name, and what the person did. */
function userDeletion(app: App, d: Deps, g: Guards) {
  const { policy, users, orgs, aegisPerms, invitations, oidc, audit } = d;
  const remove = async (req: FastifyRequest, id: string) => {
    const actor = actorOf(req);
    if (id === actor.userId) throw new AppError(409, "conflict", "You cannot delete yourself");
    const user = await users.mustGet(id);
    policy.assert(policy.deleteUser(await orgs.platformFacts(actor.userId), await aegisPerms.hasAccess(id)));
    if (isSeed(d, user.email)) throw new AppError(409, "conflict", "The bootstrap account cannot be deleted");
    await Promise.all([orgs.assertNotOnlyOwner(id), aegisPerms.assertNotLastAdmin(id)]);
    await invitations.cancelAllTo(user.email);
    await users.remove(id);
    await oidc.revoke({ userId: id });
    await audit.recordFrom(req, {
      action: "user.delete",
      targetType: "user",
      targetId: id,
      metadata: { email: user.email, name: user.name },
    });
  };
  app.delete(
    "/admin/users/:id",
    {
      preHandler: g.can("users:delete"),
      schema: op(
        {
          tag: "Users",
          summary: "Delete a user",
          description:
            "Deletes the account with its password, second factors, Google connection, picture, sessions, memberships and application access, and withdraws the open invitations to its email. There is no way back: the same email can have a new account, with another id. To stop someone for a while, suspend instead. `409` while the person is the only active OWNER of an organization, or the last one with full access to Aegis, and always for the bootstrap account (`SEED_OWNER_LOGIN`).",
          who: "users:delete. People with access to Aegis can only be deleted by someone with full access. Not yourself.",
          effects:
            "Ends every session and revokes every refresh-token family; access tokens die by TTL. Applications the person could use get `member.updated` (`access: false`) and `user.deleted`.",
          audit: "user.delete (metadata: email, name)",
          errors: [404, 409],
        },
        { params: idParam, response: { 200: okSchema } },
      ),
    },
    async (req) => {
      await remove(req, req.params.id);
      return { ok: true as const };
    },
  );
  app.post(
    "/admin/users/delete",
    {
      preHandler: g.can("users:delete"),
      schema: op(
        {
          tag: "Users",
          summary: "Delete users in bulk",
          description:
            "Deletes each listed account as `DELETE /admin/users/{id}` does, with the same rules. One that cannot be deleted does not stop the others: it comes back in `refused` with the reason. There is no way back.",
          who: "As for one user: users:delete; people with access to Aegis only by someone with full access; not yourself.",
          effects: "The same as deleting each one.",
          audit: "user.delete, one per account",
        },
        {
          body: z.object({ userIds: z.array(uuid).min(1).max(100) }),
          response: {
            200: z.object({
              deleted: z.array(uuid),
              refused: z.array(z.object({ id: uuid, status: z.number().int(), code: z.string(), message: z.string() })),
            }),
          },
        },
      ),
    },
    async (req) => {
      const deleted: string[] = [];
      const refused: { id: string; status: number; code: string; message: string }[] = [];
      // one after the other: of two owners of the same organization, the second must be refused
      for (const id of new Set(req.body.userIds)) {
        try {
          await remove(req, id);
          deleted.push(id);
        } catch (e) {
          if (!(e instanceof AppError)) throw e;
          refused.push({ id, status: e.status, code: e.code, message: e.message });
        }
      }
      return { deleted, refused };
    },
  );
}

/** Suspend / unsuspend an organization: also revokes its refresh families. */
function orgSuspension(app: App, d: Deps, g: Guards, path: Path, status: Status) {
  const { orgs, oidc, audit } = d;
  const sus = status === "SUSPENDED";
  app.post(
    `/admin/orgs/:id/${path}`,
    {
      preHandler: g.session,
      schema: op(
        {
          tag: "Organizations",
          summary: sus ? "Suspend an organization" : "Unsuspend an organization",
          description: sus
            ? "Blocks the organization: its members can no longer obtain tokens for it, and org OWNERs lose management rights over it."
            : "Re-enables the organization. Previously revoked refresh families stay revoked.",
          who: "orgs:suspend.",
          effects: sus
            ? "Revokes every refresh-token family of the org and blocks /authorize for it. Sessions are user-level, so members' sessions for other orgs are unaffected."
            : undefined,
          audit: `org.${path}`,
          errors: [404, 409],
        },
        { params: idParam, response: { 200: okSchema } },
      ),
    },
    async (req) => {
      await orgs.setStatus(actorOf(req).userId, req.params.id, status);
      if (sus) await oidc.revoke({ orgId: req.params.id });
      await audit.recordFrom(req, { action: `org.${path}`, orgId: req.params.id, targetType: "organization", targetId: req.params.id });
      return { ok: true as const };
    },
  );
}

/** Delete an organization: also revokes its refresh families. The audit keeps its id, slug and name. */
function orgDeletion(app: App, d: Deps, g: Guards) {
  const { orgs, oidc, audit } = d;
  app.delete(
    "/admin/orgs/:id",
    {
      preHandler: g.session,
      schema: op(
        {
          tag: "Organizations",
          summary: "Delete an organization",
          description:
            "Deletes an organization with its memberships, access groups, invitations, entitlements and app access. The people keep their accounts (and their other organizations).",
          who: "orgs:suspend.",
          effects: "Revokes every refresh-token family of the org.",
          audit: "org.delete (metadata: slug, name)",
          errors: [403, 404, 409],
        },
        { params: idParam, response: { 200: okSchema } },
      ),
    },
    async (req) => {
      const gone = await orgs.remove(actorOf(req).userId, req.params.id);
      await oidc.revoke({ orgId: req.params.id });
      await audit.recordFrom(req, {
        action: "org.delete",
        orgId: req.params.id,
        targetType: "organization",
        targetId: req.params.id,
        metadata: gone,
      });
      return { ok: true as const };
    },
  );
}

/** Suspend / unsuspend one membership: also revokes the user's refresh families in that org. */
function memberSuspension(app: App, d: Deps, g: Guards, path: Path, status: Status) {
  const { orgs, oidc, audit } = d;
  const sus = status === "SUSPENDED";
  app.post(
    `/admin/orgs/:id/members/:memberId/${path}`,
    {
      preHandler: g.session,
      schema: op(
        {
          tag: "Members",
          summary: sus ? "Suspend a member" : "Unsuspend a member",
          description: sus
            ? "Disables one membership. The user keeps their account and other memberships."
            : "Re-enables a suspended membership.",
          who: "Org OWNER (not the last owner), org ADMIN (MEMBERs only), or who holds the permission in Aegis.",
          effects: sus ? "Revokes the user's refresh-token families for this org." : undefined,
          audit: `org.member.${path}`,
          errors: [404],
        },
        { params: memberParams, response: { 200: okSchema } },
      ),
    },
    async (req) => {
      const m = await orgs.disableMember(actorOf(req).userId, req.params.id, req.params.memberId, status);
      if (sus) await oidc.revokeUserInOrg(m.userId, m.orgId);
      await audit.recordFrom(req, { action: `org.member.${path}`, orgId: m.orgId, targetType: "org_member", targetId: m.id });
      return { ok: true as const };
    },
  );
}

/**
 * Thin composition: admin actions that touch several modules. Every suspension revokes
 * sessions (auth) and refresh-token families (oidc) through those modules' public services.
 */
export const managementRoutes =
  (d: Deps, g: Guards): FastifyPluginAsyncZod =>
  async (app) => {
    const { orgs, oidc, audit } = d;

    for (const [path, status] of SUSPENSIONS)
      for (const register of [userSuspension, orgSuspension, memberSuspension]) register(app, d, g, path, status);
    orgDeletion(app, d, g);
    factorReset(app, d, g);
    userDeletion(app, d, g);
    userRename(app, d, g);
    emailVerify(app, d, g);
    accountRoutes(app, d, g);
    userPageRoutes(app, d, g);
    app.get(
      "/admin/me/permissions",
      {
        preHandler: g.session,
        schema: op(
          {
            tag: "Session",
            summary: "My Aegis permissions",
            description:
              "The `aegis:*` permissions the signed-in person holds in `orgId`, or in Aegis as a whole without it. The console shows only what they allow; the API checks them again on every call.",
            who: "Signed in. With `orgId`: who sees every organization in Aegis, or a member of that org (others get `404`).",
            errors: [404],
          },
          {
            querystring: z.object({ orgId: uuid.optional() }),
            response: { 200: z.object({ permissions: z.array(z.string()) }) },
          },
        ),
      },
      async (req) => {
        const { userId } = actorOf(req);
        if (req.query.orgId) await d.orgs.assertCanRead(userId, req.query.orgId); // 404 for an org they cannot see
        const held = await d.aegisPerms.scope(userId, req.query.orgId ?? null);
        return { permissions: [...held].map((p) => `aegis:${p}`).sort() };
      },
    );
    app.get(
      "/admin/health",
      {
        preHandler: g.can("health:read"),
        schema: op(
          {
            tag: "Observability",
            summary: "Readiness checks with their errors",
            description:
              "The same checks as `/readyz`, with the error text (which can name hosts and users). The public `/readyz` hides it.",
            who: "health:read.",
          },
          {
            response: {
              200: z.object({
                ok: z.boolean(),
                checks: z.record(z.string(), z.object({ ok: z.boolean(), ms: z.number(), error: z.string().optional() })),
              }),
            },
          },
        ),
      },
      () => d.health(),
    );
    imageRoutes(app, d, g);
    meRoutes(app, d, g);
    settingsRoutes(app, d, g);

    app.delete(
      "/admin/orgs/:id/members/:memberId",
      {
        preHandler: g.session,
        schema: op(
          {
            tag: "Members",
            summary: "Remove a member",
            description: "Deletes the membership and all of its application access. The user account remains.",
            who: "Org OWNER (not the last owner), org ADMIN (MEMBERs only), or who holds the permission in Aegis.",
            effects: "Revokes the user's refresh-token families for this org.",
            audit: "org.member.remove",
            errors: [404],
          },
          { params: memberParams, response: { 200: okSchema } },
        ),
      },
      async (req) => {
        const m = await orgs.disableMember(actorOf(req).userId, req.params.id, req.params.memberId, "REMOVED");
        await oidc.revokeUserInOrg(m.userId, m.orgId);
        await audit.recordFrom(req, { action: "org.member.remove", orgId: m.orgId, targetType: "org_member", targetId: m.id });
        return { ok: true as const };
      },
    );

    app.post(
      "/admin/signing-keys/rotate",
      {
        preHandler: g.can("catalog:manage"),
        schema: op(
          {
            tag: "Signing keys",
            summary: "Rotate the signing key",
            description:
              "Generates a new RS256 key and makes it the active signer. The previous key stays in `/jwks.json` until its tokens expire (`ACCESS_TOKEN_TTL` + 5 min).",
            who: "catalog:manage.",
            audit: "signing_key.rotate",
          },
          { response: { 200: z.object({ kid: z.string() }) } },
        ),
      },
      async (req) => {
        const kid = await oidc.rotateKey();
        await audit.recordFrom(req, { action: "signing_key.rotate", targetType: "signing_key", targetId: kid });
        return { kid };
      },
    );
  };
