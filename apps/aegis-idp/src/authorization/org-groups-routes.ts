import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import { z } from "zod";
import type { AuditService } from "../audit";
import { actorOf } from "../common/auth";
import type { Guards } from "../common/guards";
import { op } from "../common/openapi";
import { groupName, idParam, okSchema, uuid } from "../common/schemas";
import type { OrgGroupsService } from "./contract";

const tag = "Access groups";
const apps = z
  .array(z.object({ applicationId: uuid, roleIds: z.array(uuid).max(100) }))
  .max(50)
  .describe("the applications the group opens, with its roles in each; no role: the person enters without one");
const groupDto = z.object({
  id: uuid,
  name: z.string(),
  members: z.number().int().describe("how many people are in it"),
  apps: z.array(z.object({ applicationId: uuid, roleIds: z.array(uuid) })),
});
const params = z.object({ id: uuid, groupId: uuid });
const who =
  "access:assign in that org. Without access:assign_all (an org ADMIN): only `delegable` roles, and never the access of an OWNER.";
const next = "Changes apply to tokens at the next refresh.";

export const orgGroupsRoutes =
  (groups: OrgGroupsService, audit: AuditService, g: Guards): FastifyPluginAsyncZod =>
  async (app) => {
    const uid = (req: Parameters<typeof actorOf>[0]) => actorOf(req).userId;
    const onGroup = (action: string, orgId: string, id: string, metadata: Record<string, unknown>) => ({
      action,
      orgId,
      targetType: "org_group",
      targetId: id,
      metadata,
    });

    app.get(
      "/admin/orgs/:id/groups",
      {
        preHandler: g.session,
        schema: op(
          {
            tag,
            summary: "List an organization's access groups",
            description:
              "Each group with the applications it opens and how many people are in it. A person's access is the sum of their groups and of what they were given directly. Who is in a group: `GET /admin/orgs/{id}/members?groupId=`.",
            who: "members:read in that org.",
            errors: [403, 404],
          },
          {
            params: idParam,
            querystring: z.object({ memberId: uuid.optional().describe("only the groups this member is in") }),
            response: { 200: z.array(groupDto) },
          },
        ),
      },
      (req) => groups.list(uid(req), req.params.id, req.query.memberId),
    );
    app.post(
      "/admin/orgs/:id/groups",
      {
        preHandler: g.session,
        schema: op(
          {
            tag,
            summary: "Create an access group",
            description:
              "At most 100 per organization. The applications must be released to it (`403`), and each role must be of the application it is listed under (`422`).",
            who,
            audit: "org.group.create",
            errors: [403, 404, 409, 422],
          },
          {
            params: idParam,
            body: z.object({ name: groupName, apps: apps.default([]), memberIds: z.array(uuid).max(200).default([]) }),
            response: { 201: groupDto },
          },
        ),
      },
      async (req, reply) => {
        const r = await groups.create(uid(req), req.params.id, req.body);
        await audit.recordFrom(
          req,
          onGroup("org.group.create", req.params.id, r.id, { name: r.name, apps: r.apps, memberIds: req.body.memberIds }),
        );
        return reply.status(201).send(r);
      },
    );
    app.patch(
      "/admin/orgs/:id/groups/:groupId",
      {
        preHandler: g.session,
        schema: op(
          {
            tag,
            summary: "Change an access group",
            description: "Its name, or the complete set of applications it opens (with the roles). It counts for everyone in the group.",
            who,
            effects: `${next} The applications get \`member.updated\`.`,
            audit: "org.group.update",
            errors: [403, 404, 409, 422],
          },
          { params, body: z.object({ name: groupName.optional(), apps: apps.optional() }), response: { 200: groupDto } },
        ),
      },
      async (req) => {
        const { group, from } = await groups.update(uid(req), req.params.id, req.params.groupId, req.body);
        const metadata = { name: group.name, from, ...(req.body.apps ? { apps: group.apps } : {}) };
        await audit.recordFrom(req, onGroup("org.group.update", req.params.id, group.id, metadata));
        return group;
      },
    );
    app.delete(
      "/admin/orgs/:id/groups/:groupId",
      {
        preHandler: g.session,
        schema: op(
          {
            tag,
            summary: "Delete an access group",
            description: "The people stay in the organization and lose what only this group gave them.",
            who,
            effects: next,
            audit: "org.group.delete",
            errors: [403, 404],
          },
          { params, response: { 200: okSchema } },
        ),
      },
      async (req) => {
        const { id, groupId } = req.params;
        const gone = await groups.remove(uid(req), id, groupId);
        await audit.recordFrom(req, onGroup("org.group.delete", id, groupId, gone));
        return { ok: true as const };
      },
    );
    for (const [method, on, action] of [
      ["put", true, "org.group.member_add"],
      ["delete", false, "org.group.member_remove"],
    ] as const)
      app[method](
        "/admin/orgs/:id/groups/:groupId/members/:memberId",
        {
          preHandler: g.session,
          schema: op(
            {
              tag,
              summary: on ? "Put a member in an access group" : "Take a member out of an access group",
              description: "Idempotent.",
              who,
              effects: next,
              audit: action,
              errors: [403, 404],
            },
            { params: params.extend({ memberId: uuid }), response: { 200: okSchema } },
          ),
        },
        async (req) => {
          const { id, groupId, memberId } = req.params;
          const metadata = await groups.setMember(uid(req), id, groupId, memberId, on);
          await audit.recordFrom(req, { action, orgId: id, targetType: "org_member", targetId: memberId, metadata });
          return { ok: true as const };
        },
      );
  };
