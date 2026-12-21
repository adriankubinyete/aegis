import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import { z } from "zod";
import { actorOf } from "../common/auth";
import type { Guards } from "../common/guards";
import { op } from "../common/openapi";
import { uuid } from "../common/schemas";
import type { OrganizationsService } from "../organizations";
import type { OverviewService } from "./contract";

const n = z.number().int();
const overviewDto = z.object({
  members: n.nullable().describe("members of `orgId`; null without it"),
  users: n.nullable().describe("every account; null with `orgId`"),
  noOrg: n.nullable().describe("people in no organization; null with `orgId`"),
  orgs: n.nullable().describe("every organization; null with `orgId`"),
  apps: n.nullable().describe("applications the org may use, or the whole catalog"),
  invites: z
    .object({
      pending: n,
      expired: n.describe("expired in the last 30 days without being accepted"),
    })
    .nullable(),
  factors: z.object({ active: n.describe("active people"), without: n.describe("of them, how many have no second factor") }).nullable(),
  noApp: n.nullable().describe("active members with no application, where the org has one to give"),
  access: z
    .object({
      total: n,
      people: n.describe("different people in the whole period"),
      days: z.array(z.object({ day: z.string().describe("yyyy-mm-dd, São Paulo time"), count: n, people: n })).max(30),
    })
    .nullable()
    .describe("sign-ins to applications in the last 30 days, oldest day first"),
});

export const overviewRoutes =
  (overview: OverviewService, orgs: OrganizationsService, g: Guards): FastifyPluginAsyncZod =>
  async (app) => {
    app.get(
      "/admin/overview",
      {
        preHandler: g.session,
        schema: op(
          {
            tag: "Organizations",
            summary: "Numbers for the console's home",
            description:
              "Counts and daily sign-ins of one organization (`orgId`) or, without it, of the whole of Aegis. Each part is null when the caller lacks its permission: `members:read` (members, apps), `members:invite` (invites), `members:manage` (factors, noApp), `audit:read` (access); without an organization also `users:read` (users, noOrg) and `catalog:read`.",
            who: "Signed in. With `orgId`: who sees every organization in Aegis, or a member of that org (others get `404`).",
            errors: [400, 404],
          },
          { querystring: z.object({ orgId: uuid.optional() }), response: { 200: overviewDto } },
        ),
      },
      async (req) => {
        const { userId } = actorOf(req);
        if (req.query.orgId) await orgs.assertCanRead(userId, req.query.orgId);
        return overview.read(userId, req.query.orgId ?? null);
      },
    );
  };
