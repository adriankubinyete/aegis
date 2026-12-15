import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import { z } from "zod";
import type { Guards } from "../common/guards";
import { op } from "../common/openapi";
import { pageOf, pageQuery, sortQuery } from "../common/paging";
import { idParam, uuid } from "../common/schemas";
import type { UsersService } from "./contract";
import { userDto } from "./schemas";

export const usersRoutes =
  (users: UsersService, g: Guards): FastifyPluginAsyncZod =>
  async (app) => {
    const tag = "Users";
    app.get(
      "/admin/users",
      {
        preHandler: g.staff,
        schema: op(
          {
            tag,
            summary: "List users",
            description:
              "Lists global user identities, newest first. A user is one identity that can belong to many organizations. `q` searches email and name (contains, any case) over every user; `orgId` keeps only members of that organization. Keyset paged (`limit`, `cursor`).",
            who: "Platform OWNER or ADMIN only.",
            errors: [],
          },
          {
            querystring: pageQuery.extend({
              ...sortQuery(["createdAt", "email", "name"] as const, "createdAt", "desc").shape,
              orgId: uuid.optional().describe("only members of this organization"),
              status: z.enum(["ACTIVE", "SUSPENDED"]).optional(),
              kind: z.enum(["HUMAN", "SERVICE"]).optional(),
            }),
            response: {
              200: pageOf(
                userDto.extend({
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
      (req) => users.list(req.query),
    );

    app.get(
      "/admin/users/:id",
      {
        preHandler: g.staff,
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
