// Accounts made by platform staff (with or without an organization), and the links that let the person set a password.
import type { FastifyRequest } from "fastify";
import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import { z } from "zod";
import type { AuditService } from "../audit";
import type { OrgRole, PolicyService } from "../authorization";
import { actorOf } from "../common/auth";
import { AppError, conflict } from "../common/errors";
import type { Guards } from "../common/guards";
import type { Mailer } from "../common/mailer";
import { op } from "../common/openapi";
import { email, idParam, uuid } from "../common/schemas";
import { type CredentialsService, deliverPasswordLink, delivery } from "../credentials";
import type { OrganizationsService } from "../organizations";
import type { UsersService } from "../users";

type App = Parameters<FastifyPluginAsyncZod>[0];
export type AccountDeps = {
  users: UsersService;
  orgs: OrganizationsService;
  policy: PolicyService;
  audit: AuditService;
  credentials: CredentialsService;
  mailer: Mailer | null;
  issuer: string;
};

const createBody = z.object({
  email,
  name: z.string().trim().min(1).max(120),
  org: z
    .object({ id: uuid, role: z.enum(["OWNER", "ADMIN", "MEMBER"]).default("MEMBER") })
    .optional()
    .describe("join this organization at once; never the platform org"),
  delivery: z
    .enum([...delivery.options, "none"])
    .default("none")
    .describe("what to do with the activation link; none: make one later"),
});
const linkFields = {
  emailed: z.boolean().describe("true: the link went out by email"),
  link: z.string().nullable().describe("shown once, to hand over; null when it was emailed or none was made"),
};

/** Adding someone straight to an org: never the platform org, and only a role whose powers the actor holds. */
export async function assertCanAdd(d: Pick<AccountDeps, "orgs" | "policy">, actorId: string, orgId: string, role: OrgRole) {
  const org = await d.orgs.mustGet(orgId);
  if (org.kind === "PLATFORM") throw new AppError(403, "forbidden", "The platform org takes invitations only");
  const facts = await d.orgs.actorFacts(actorId, orgId);
  d.policy.assert(d.policy.inviteMember(facts, role));
  await d.orgs.assertGivesRoles(facts, [role]);
  return org;
}

export function accountRoutes(app: App, d: AccountDeps, g: Guards) {
  const { users, orgs, policy, audit, credentials } = d;
  const sendLink = async (req: FastifyRequest, user: { id: string; email: string }, how: "email" | "link") => {
    const l = await credentials.createLink(user.id);
    const r = await deliverPasswordLink({ ...d, log: app.log }, user.email, l, how);
    await audit.recordFrom(req, {
      action: "user.password_link",
      targetType: "user",
      targetId: user.id,
      metadata: { kind: l.kind, delivery: r.emailed ? "email" : "link" },
    });
    return { ...r, kind: l.kind, expiresAt: l.expiresAt };
  };

  app.post(
    "/admin/users",
    {
      preHandler: g.can("users:create"),
      schema: op(
        {
          tag: "Users",
          summary: "Create an account",
          description:
            "Creates the account without a password: it waits for activation until the person opens an activation link and chooses one. An organization is optional. With `delivery: email` and no SMTP (or a failed send), the link comes back instead.",
          who: "users:create at platform scope; with `org`, also members:invite there and every power of the role.",
          audit: "user.create, org.member.add, user.password_link",
          errors: [403, 404, 409],
        },
        { body: createBody, response: { 201: z.object({ id: uuid, email: z.string(), ...linkFields }) } },
      ),
    },
    async (req, reply) => {
      const { org, delivery: how, ...who } = req.body;
      if (org) {
        const o = await assertCanAdd(d, actorOf(req).userId, org.id, org.role);
        if (o.status !== "ACTIVE") throw conflict("Organization is suspended");
      }
      const user = await users.create(who);
      await audit.recordFrom(req, { action: "user.create", targetType: "user", targetId: user.id, metadata: { email: user.email } });
      if (org) {
        const m = await orgs.addMember(org.id, user.id, org.role);
        await audit.recordFrom(req, {
          action: "org.member.add",
          orgId: org.id,
          targetType: "org_member",
          targetId: m.id,
          metadata: { member: user.email, orgRole: org.role },
        });
      }
      const sent = how === "none" ? { emailed: false, link: null } : await sendLink(req, user, how);
      return reply.status(201).send({ id: user.id, email: user.email, emailed: sent.emailed, link: sent.link });
    },
  );

  app.post(
    "/admin/users/:id/password-link",
    {
      preHandler: g.can("users.password:reset"),
      schema: op(
        {
          tag: "Users",
          summary: "Make an activation or password link",
          description:
            "For an account that waits for activation (7 days), or to reset the password of an active one (24 hours). Emailed, or returned to hand over: whoever opens it sets the password, so confirm who is asking. Earlier links keep working until one is used; at most 10 live ones.",
          who: "users.password:reset at platform scope. Platform OWNER/ADMIN accounts: a platform OWNER only. Not yourself.",
          audit: "user.password_link (kind and delivery, never the link)",
          errors: [403, 404, 409],
        },
        {
          params: idParam,
          body: z.object({ delivery }),
          response: { 200: z.object({ kind: z.enum(["activate", "reset"]), expiresAt: z.date(), ...linkFields }) },
        },
      ),
    },
    async (req) => {
      const actor = actorOf(req);
      if (req.params.id === actor.userId) throw conflict("You cannot make a password link for yourself");
      const user = await users.mustGet(req.params.id);
      policy.assert(policy.resetPassword(await orgs.platformFacts(actor.userId), (await orgs.platformFacts(user.id)).platformRole));
      return sendLink(req, user, req.body.delivery);
    },
  );
}
