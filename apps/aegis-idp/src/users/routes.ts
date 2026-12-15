import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import { z } from "zod";
import type { AegisPermissionsService } from "../authorization";
import { actorOf } from "../common/auth";
import type { Guards } from "../common/guards";
import { op } from "../common/openapi";
import { pageOf, pageQuery, sortQuery } from "../common/paging";
import { idParam, uuid } from "../common/schemas";
import type { UsersService } from "./contract";
import { userDto } from "./schemas";

export const usersRoutes =
  (users: UsersService, aegisPerms: AegisPermissionsService, g: Guards): FastifyPluginAsyncZod =>
  async (app) => {
    const tag = "Users";
    app.get(
      "/admin/users",
      {
        preHandler: g.canInOrg("users:read"),
        schema: op(
          {
            tag,
            summary: "List users",
            description:
              "Lists global user identities, newest first. A user is one identity that can belong to many organizations. `q` searches email and name (contains, any case) over every user; `orgId` keeps only members of that organization. Keyset paged (`limit`, `cursor`).",
            who: "users:read at platform scope; with `orgId`, users:read in that org (then each person shows that org only).",
            errors: [403],
          },
          {
            querystring: pageQuery.extend({
              ...sortQuery(["createdAt", "email", "name"] as const, "createdAt", "desc").shape,
              orgId: uuid.optional().describe("only members of this organization"),
              status: z
                .enum(["ACTIVE", "SUSPENDED", "PENDING"])
                .optional()
                .describe("PENDING: active, but waits for activation (no password)"),
              kind: z.enum(["HUMAN", "SERVICE"]).optional(),
            }),
            response: {
              200: pageOf(
                userDto.extend({
                  activated: z.boolean().describe("false: the account waits for the person to choose a password"),
                  orgs: z
                    .array(
                      z.object({
                        id: uuid,
                        name: z.string(),
                        iconUpdatedAt: z.date().nullable(),
                        memberId: uuid.describe("the membership, for the member routes"),
                        status: z.enum(["ACTIVE", "SUSPENDED"]).describe("the membership's status in that org"),
                      }),
                    )
                    .describe("the organizations this person belongs to, by name"),
                }),
              ),
            },
          },
        ),
      },
      async (req) => {
        const page = await users.list(req.query);
        const { orgId } = req.query;
        if (!orgId || (await aegisPerms.scope(actorOf(req).userId, null)).has("users:read")) return page;
        // read through one org only: the other companies of each person are not theirs to see
        return { ...page, items: page.items.map((u) => ({ ...u, orgs: u.orgs.filter((o) => o.id === orgId) })) };
      },
    );

    app.get(
      "/admin/users/:id",
      {
        preHandler: g.can("users:read"),
        schema: op(
          {
            tag,
            summary: "Get a user",
            description: "Returns one user by id.",
            who: "Platform OWNER or ADMIN only.",
            errors: [404],
          },
          { params: idParam, response: { 200: userDto } },
        ),
      },
      (req) => users.mustGet(req.params.id),
    );
  };
