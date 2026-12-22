// The console's user page (users:read): one person across every organization, and adding them to another org.
import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import { z } from "zod";
import type { AuditService } from "../audit";
import type { AuthorizationService, PolicyService } from "../authorization";
import { actorOf } from "../common/auth";
import type { Guards } from "../common/guards";
import { op } from "../common/openapi";
import { idParam, uuid } from "../common/schemas";
import type { CredentialsService } from "../credentials";
import type { OrganizationsService } from "../organizations";
import type { UsersService } from "../users";
import { assertCanAdd } from "./accounts";

type App = Parameters<FastifyPluginAsyncZod>[0];
export type UserPageDeps = {
  users: UsersService;
  orgs: OrganizationsService;
  authz: AuthorizationService;
  audit: AuditService;
  policy: PolicyService;
  credentials: CredentialsService;
  /** counts only: never a secret */
  factorSummary: (userId: string) => Promise<{ passkeys: number; totp: boolean; recoveryCodes: number; google: string | null }>;
  /** SEED_OWNER_LOGIN: the way back in, recreated at every start; it cannot be deleted or suspended */
  seedLogin: string | null;
};

/** the bootstrap account (SEED_OWNER_LOGIN) */
export const isSeed = (d: { seedLogin: string | null }, email: string) => !!d.seedLogin && email.toLowerCase() === d.seedLogin;

const role = z.enum(["OWNER", "ADMIN", "MEMBER"]);
const access = z.object({
  applicationId: uuid,
  direct: z.boolean().describe("false: only the access groups open it"),
  roleIds: z.array(uuid),
  permissionIds: z.array(uuid),
  groups: z.array(z.object({ id: uuid, name: z.string(), roleIds: z.array(uuid) })),
});
const overview = z.object({
  user: z.object({
    id: uuid,
    email: z.string(),
    name: z.string(),
    status: z.enum(["ACTIVE", "SUSPENDED"]),
    createdAt: z.date(),
    avatarUpdatedAt: z.date().nullable(),
    activated: z.boolean().describe("false: the account waits for the person to choose a password"),
    emailVerifiedAt: z.date().nullable().describe("when the person first used a link that only their inbox had"),
    seed: z.boolean().describe("the bootstrap account (SEED_OWNER_LOGIN): it cannot be deleted or suspended"),
  }),
  factors: z.object({
    passkeys: z.number(),
    totp: z.boolean(),
    recoveryCodes: z.number(),
    google: z.string().nullable().describe("the Google account connected"),
  }),
  lastLoginAt: z.date().nullable(),
  memberships: z.array(
    z.object({
      memberId: uuid,
      orgId: uuid,
      orgSlug: z.string(),
      orgName: z.string(),
      orgIconUpdatedAt: z.date().nullable(),
      orgRole: role,
      status: z.string(),
      apps: z.array(access),
    }),
  ),
});
const activityQuery = z.object({ limit: z.coerce.number().int().min(1).max(100).default(20) });
const addBody = z.object({ userId: uuid, orgRole: role.default("MEMBER") });

export function userPageRoutes(app: App, d: UserPageDeps, g: Guards) {
  const { users, orgs, authz, audit, factorSummary } = d;

  app.get(
    "/admin/users/:id/overview",
    {
      preHandler: g.can("users:read"),
      schema: op(
        {
          tag: "Users",
          summary: "A user across every organization",
          description:
            "The person (name, email, status), their factor counts, the last sign-in, and every membership with its app access (roles, direct grants and access groups). For the console's user page.",
          who: "users:read in Aegis. Org owners and admins use the organization's members.",
          errors: [404],
        },
        { params: idParam, response: { 200: overview } },
      ),
    },
    async (req) => {
      const me = actorOf(req).userId;
      const user = await users.mustGet(req.params.id);
      const [factors, logins, memberships] = await Promise.all([
        factorSummary(user.id),
        audit.list({ actorId: user.id, action: "auth.login", limit: 1 }),
        orgs.membershipsOf(user.id),
      ]);
      const withApps = await Promise.all(memberships.map(async (m) => ({ ...m, apps: await authz.listAccess(me, m.orgId, m.memberId) })));
      return {
        user: {
          id: user.id,
          email: user.email,
          name: user.name,
          status: user.status,
          createdAt: user.createdAt,
          avatarUpdatedAt: user.avatarUpdatedAt,
          activated: user.kind === "SERVICE" || (await d.credentials.activated(user.id)),
          emailVerifiedAt: user.emailVerifiedAt,
          seed: isSeed(d, user.email),
        },
        factors,
        lastLoginAt: logins.items[0]?.at ?? null,
        memberships: withApps,
      };
    },
  );

  app.get(
    "/admin/users/:id/activity",
    {
      preHandler: g.can("users:read"),
      schema: op(
        {
          tag: "Users",
          summary: "A user's recent activity",
          description: "Audit events where the user acted, or was the target (as a user or as a member of any organization), newest first.",
          who: "users:read in Aegis.",
          errors: [404],
        },
        {
          params: idParam,
          querystring: activityQuery,
          response: {
            200: z.object({
              items: z.array(
                z.object({
                  id: uuid,
                  at: z.date(),
                  action: z.string(),
                  orgId: uuid.nullable(),
                  actorId: uuid.nullable(),
                  actorEmail: z.string().nullable().describe("null with an `actorId`: that account was deleted"),
                  actorAvatarUpdatedAt: z.date().nullable().describe("the actor's picture: /users/{actorId}/avatar; null = none"),
                  actorAppId: uuid.nullable().describe("the application that acted through /v1"),
                  actorAppName: z.string().nullable(),
                  metadata: z.unknown(),
                }),
              ),
            }),
          },
        },
      ),
    },
    async (req) => {
      const user = await users.mustGet(req.params.id);
      const memberIds = (await orgs.membershipsOf(user.id)).map((m) => m.memberId);
      const page = await audit.list({ subjectIds: [user.id, ...memberIds], limit: req.query.limit });
      const actors = await users.actorsOf(page.items.flatMap((e) => (e.actorId ? [e.actorId] : [])));
      return {
        items: page.items.map((e) => ({
          id: e.id,
          at: e.at,
          action: e.action,
          orgId: e.orgId,
          actorId: e.actorId,
          actorEmail: e.actorId ? (actors[e.actorId]?.email ?? null) : null,
          actorAvatarUpdatedAt: e.actorId ? (actors[e.actorId]?.avatarUpdatedAt ?? null) : null,
          actorAppId: e.actorAppId,
          actorAppName: e.actorAppName,
          metadata: e.metadata,
        })),
      };
    },
  );

  app.post(
    "/admin/orgs/:id/members",
    {
      preHandler: g.can("members:invite"),
      schema: op(
        {
          tag: "Members",
          summary: "Add an existing user to an organization",
          description: "Adds the user directly, without an invitation. App access is set afterwards, like for any member.",
          who: "members:invite in Aegis. Org owners and admins invite instead.",
          audit: "org.member.add (member email and org role)",
          errors: [403, 404, 409],
        },
        {
          params: idParam,
          body: addBody,
          response: { 201: z.object({ id: uuid, orgId: uuid, userId: uuid, orgRole: role, status: z.string() }) },
        },
      ),
    },
    async (req, reply) => {
      const org = await assertCanAdd(d, actorOf(req).userId, req.params.id, req.body.orgRole);
      const user = await users.mustGet(req.body.userId);
      const m = await orgs.addMember(org.id, user.id, req.body.orgRole);
      // an application made this account and may still hold its activation link: it must not open into this org
      if (user.createdByAppId && !(await d.credentials.activated(user.id))) await d.credentials.revokeLinks(user.id);
      await audit.recordFrom(req, {
        action: "org.member.add",
        orgId: org.id,
        targetType: "org_member",
        targetId: m.id,
        metadata: { member: user.email, orgRole: req.body.orgRole },
      });
      return reply.status(201).send({ id: m.id, orgId: m.orgId, userId: m.userId, orgRole: m.orgRole, status: m.status });
    },
  );
}
