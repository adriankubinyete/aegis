import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import { z } from "zod";
import type { Guards } from "../common/guards";
import { op } from "../common/openapi";
import { idParam, page } from "../common/schemas";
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
            description: "Lists global user identities, newest first. A user is one identity that can belong to many organizations.",
            who: "Platform OWNER or ADMIN only.",
            errors: [],
          },
          { querystring: page, response: { 200: z.array(userDto) } },
        ),
      },
      (req) => users.list(req.query.limit),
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
