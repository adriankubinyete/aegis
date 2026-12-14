import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import { z } from "zod";
import type { AuditService } from "../audit";
import type { AuthService } from "../auth";
import type { PolicyService } from "../authorization";
import { actorOf } from "../common/auth";
import { AppError } from "../common/errors";
import type { Guards } from "../common/guards";
import { op } from "../common/openapi";
import { idParam, okSchema, uuid } from "../common/schemas";
import type { OidcService } from "../oidc";
import type { OrganizationsService } from "../organizations";
import type { UsersService } from "../users";

type Deps = {
  policy: PolicyService;
  users: UsersService;
  orgs: OrganizationsService;
  auth: AuthService;
  oidc: OidcService;
  audit: AuditService;
  /** removes every passkey, authenticator app and recovery code of the user */
  clearFactors: (userId: string) => Promise<void>;
};
const memberParams = z.object({ id: uuid, memberId: uuid });

type App = Parameters<FastifyPluginAsyncZod>[0];
const SUSPENSIONS = [
  ["suspend", "SUSPENDED"],
  ["unsuspend", "ACTIVE"],
] as const;
type Path = (typeof SUSPENSIONS)[number][0];
type Status = (typeof SUSPENSIONS)[number][1];

/** Suspend / unsuspend a user globally: also revokes their sessions and refresh families. */
function userSuspension(app: App, d: Deps, g: Guards, path: Path, status: Status) {
  const { policy, users, orgs, auth, oidc, audit } = d;
  const sus = status === "SUSPENDED";
  app.post(
    `/admin/users/:id/${path}`,
    {
      preHandler: g.staff,
      schema: op(
        {
          tag: "Users",
          summary: sus ? "Suspend a user" : "Unsuspend a user",
          description: sus
            ? "Globally disables the account in every organization."
            : "Re-enables a suspended account. Revoked sessions and tokens are not restored.",
          who: "Platform OWNER or ADMIN. Platform OWNER/ADMIN accounts can only be touched by a platform OWNER. You cannot suspend yourself.",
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
      await users.mustGet(req.params.id);
      policy.assert(policy.suspendUser(await orgs.platformFacts(actor.userId), (await orgs.platformFacts(req.params.id)).platformRole));
      await users.setStatus(req.params.id, status);
      if (sus) await Promise.all([auth.revokeUserSessions(req.params.id), oidc.revoke({ userId: req.params.id })]);
      await audit.recordFrom(req, { action: `user.${path}`, targetType: "user", targetId: req.params.id });
      return { ok: true as const };
    },
  );
}

/** A user who lost every factor (recovery codes included): staff clear them so the user can enroll again. */
function factorReset(app: App, d: Deps, g: Guards) {
  const { policy, users, orgs, auth, oidc, audit, clearFactors } = d;
  app.post(
    "/admin/users/:id/reset-factors",
    {
      preHandler: g.staff,
      schema: op(
        {
          tag: "Users",
          summary: "Reset a user's second factors",
          description:
            "Deletes the user's passkeys, authenticator app and recovery codes. The user then signs in with the password and enrolls a new factor at `/login/stepup` (a platform member must; trust on first use). Confirm the person's identity out of band first: whoever holds the password enrolls next.",
          who: "Platform OWNER or ADMIN. Platform OWNER/ADMIN accounts can only be reset by a platform OWNER. Not yourself: use the Security page.",
          effects: "Revokes all browser sessions and all refresh-token families of the user; access tokens die by TTL.",
          audit: "user.factors_reset",
          errors: [404, 409],
        },
        { params: idParam, response: { 200: okSchema } },
      ),
    },
    async (req) => {
      const actor = actorOf(req);
      if (req.params.id === actor.userId) throw new AppError(409, "conflict", "You cannot reset your own factors");
      await users.mustGet(req.params.id);
      policy.assert(policy.resetFactors(await orgs.platformFacts(actor.userId), (await orgs.platformFacts(req.params.id)).platformRole));
      await clearFactors(req.params.id);
      await Promise.all([auth.revokeUserSessions(req.params.id), oidc.revoke({ userId: req.params.id })]);
      await audit.recordFrom(req, { action: "user.factors_reset", targetType: "user", targetId: req.params.id });
      return { ok: true as const };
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
            ? "Blocks the organization: its members can no longer obtain tokens for it, and org OWNERs lose management rights over it. The PLATFORM org cannot be suspended."
            : "Re-enables the organization. Previously revoked refresh families stay revoked.",
          who: "Platform OWNER or ADMIN only.",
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
          who: "Org OWNER (not the last owner), org ADMIN (MEMBERs only), platform staff.",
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
    factorReset(app, d, g);

    app.delete(
      "/admin/orgs/:id/members/:memberId",
      {
        preHandler: g.session,
        schema: op(
          {
            tag: "Members",
            summary: "Remove a member",
            description: "Deletes the membership and all of its application access. The user account remains.",
            who: "Org OWNER (not the last owner), org ADMIN (MEMBERs only), platform staff.",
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
        preHandler: g.staff,
        schema: op(
          {
            tag: "Signing keys",
            summary: "Rotate the signing key",
            description:
              "Generates a new RS256 key and makes it the active signer. The previous key stays in `/jwks.json` until its tokens expire (`ACCESS_TOKEN_TTL` + 5 min).",
            who: "Platform OWNER or ADMIN only.",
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
