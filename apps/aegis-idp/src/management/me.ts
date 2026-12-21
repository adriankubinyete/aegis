// The signed-in person's own profile: their name, and where they belong.
import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import { z } from "zod";
import type { AuditService } from "../audit";
import type { AuthorizationService } from "../authorization";
import { actorOf } from "../common/auth";
import { AppError } from "../common/errors";
import type { Guards } from "../common/guards";
import { op } from "../common/openapi";
import { uuid } from "../common/schemas";
import type { OrganizationsService } from "../organizations";
import type { SettingsService } from "../settings";
import { type UsersService, userDto } from "../users";
import { checkTarget } from "../webhooks";

type App = Parameters<FastifyPluginAsyncZod>[0];
type Deps = {
  users: UsersService;
  orgs: OrganizationsService;
  authz: AuthorizationService;
  audit: AuditService;
  settings: SettingsService;
  production: boolean;
};

const myOrg = z.object({
  id: uuid,
  name: z.string(),
  iconUpdatedAt: z.date().nullable(),
  orgRole: z.enum(["OWNER", "ADMIN", "MEMBER"]),
  since: z.date(),
  active: z.boolean().describe("false: the membership or the organization is suspended; nothing opens through it"),
  apps: z.array(
    z.object({
      id: uuid,
      name: z.string(),
      iconUrl: z.string().nullable(),
      roles: z.array(z.string()).describe("your roles in this application, by name"),
      open: z.boolean().describe("false: you cannot sign in to it through this organization now"),
    }),
  ),
});

/** a Discord webhook gets a Discord message (an embed), not our JSON */
const DISCORD = /^https:\/\/(?:(?:ptb|canary)\.)?discord(?:app)?\.com\/api\/webhooks\//i;

export function meRoutes(app: App, { users, orgs, authz, audit, settings, production }: Deps, g: Guards) {
  app.post(
    "/me/feedback",
    {
      preHandler: g.session,
      config: { rateLimit: { max: 5, timeWindow: "1 minute" } },
      schema: op(
        {
          tag: "Users",
          summary: "Send feedback",
          description:
            'Posts the message to the feedback webhook as JSON: `{ type: "aegis.feedback", message, page, user: { id, email, name }, at }`, or as a Discord message when the address is a Discord webhook. `404` when it is not set; `502` when the webhook does not answer 2xx within 5 seconds.',
          who: "Signed in. 5 a minute.",
          errors: [400, 404, 429, 502],
        },
        {
          body: z.object({
            message: z.string().trim().min(1).max(2000),
            page: z.string().max(300).describe("the console path the person was on"),
          }),
          response: { 204: z.null().describe("no content") },
        },
      ),
    },
    async (req, reply) => {
      const feedbackUrl = (await settings.feedback()).url;
      if (!feedbackUrl) throw new AppError(404, "not_found", "Feedback is off: no webhook is set");
      if (await checkTarget(feedbackUrl, production)) throw new AppError(502, "bad_gateway", "The feedback webhook address is not allowed");
      const u = await users.mustGet(actorOf(req).userId);
      const at = new Date();
      const body = DISCORD.test(feedbackUrl)
        ? {
            username: "Aegis",
            // a message never pings anyone, whatever it holds
            allowed_mentions: { parse: [] },
            embeds: [
              {
                title: "Feedback",
                description: req.body.message,
                fields: [
                  { name: "Quem", value: `${u.name || "—"} (${u.email})`.slice(0, 1024) },
                  { name: "Página", value: req.body.page || "—" },
                ],
                timestamp: at.toISOString(),
              },
            ],
          }
        : { type: "aegis.feedback", message: req.body.message, page: req.body.page, user: { id: u.id, email: u.email, name: u.name }, at };
      const res = await fetch(feedbackUrl, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(body),
        redirect: "error",
        signal: AbortSignal.timeout(5000),
      }).catch(() => null);
      if (!res?.ok) throw new AppError(502, "bad_gateway", "The feedback webhook did not accept the message");
      return reply.status(204).send(null);
    },
  );

  app.patch(
    "/me",
    {
      preHandler: g.session,
      schema: op(
        {
          tag: "Users",
          summary: "Change my name",
          description: "The name people and applications see. Applications get the new one at the next sign-in or token refresh.",
          who: "Signed in (yourself).",
          audit: "user.update (the name before and after)",
          errors: [400],
        },
        { body: z.object({ name: z.string().trim().min(1).max(120) }), response: { 200: userDto } },
      ),
    },
    async (req) => {
      const { userId } = actorOf(req);
      const was = (await users.mustGet(userId)).name;
      const u = await users.rename(userId, req.body.name);
      await audit.recordFrom(req, { action: "user.update", targetType: "user", targetId: u.id, metadata: { from: was, to: u.name } });
      return u;
    },
  );
  app.get(
    "/me/orgs",
    {
      preHandler: g.session,
      schema: op(
        {
          tag: "Users",
          summary: "My organizations",
          description: "Every organization you belong to, by name, with your role and the applications you can use in it.",
          who: "Signed in (yourself).",
        },
        { response: { 200: z.array(myOrg) } },
      ),
    },
    async (req) => {
      const ms = await orgs.membershipsOf(actorOf(req).userId);
      const apps = Map.groupBy(await authz.appsOf(ms.map((m) => m.memberId)), (a) => a.memberId);
      return ms
        .map((m) => {
          const active = m.status === "ACTIVE" && m.orgStatus === "ACTIVE";
          return {
            id: m.orgId,
            name: m.orgName,
            iconUpdatedAt: m.orgIconUpdatedAt,
            orgRole: m.orgRole,
            since: m.since,
            active,
            apps: (apps.get(m.memberId) ?? []).map(({ memberId: _, ...a }) => ({ ...a, open: a.open && active })),
          };
        })
        .sort((a, b) => a.name.localeCompare(b.name, "pt-BR", { numeric: true }));
    },
  );
}
