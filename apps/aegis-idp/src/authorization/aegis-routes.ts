// Who may act in Aegis itself: the people, the access groups and what each role may do in its company.
import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import { z } from "zod";
import type { AuditService } from "../audit";
import { actorOf } from "../common/auth";
import type { Guards } from "../common/guards";
import { op } from "../common/openapi";
import { groupName, idParam, okSchema, uuid } from "../common/schemas";
import { ALL_PERMISSIONS, ORG_PERMISSIONS } from "./aegis-catalog";
import type { AegisPermissionsService } from "./contract";

const permissions = z.array(z.enum(ALL_PERMISSIONS)).min(1).max(ALL_PERMISSIONS.length);
const role = z.enum(["OWNER", "ADMIN", "MEMBER"]);
const groupDto = z.object({
  id: uuid,
  name: z.string(),
  permissions: z.array(z.string()).describe("without the `aegis:` prefix"),
  members: z.number().int().describe("how many people are in it"),
});
const personDto = z.object({
  userId: uuid,
  email: z.string(),
  name: z.string(),
  avatarUpdatedAt: z.date().nullable(),
  status: z.enum(["ACTIVE", "SUSPENDED"]),
  admin: z.boolean().describe("full access: everything, in every organization"),
  fixed: z.boolean().describe("the first account: its full access cannot be taken"),
  groupIds: z.array(uuid),
});
const read = "permissions:manage.";
const write = "permissions:manage, and every permission the change gives or takes.";
const tag = "Aegis access";

export const aegisRoutes =
  (
    aegis: AegisPermissionsService,
    audit: AuditService,
    g: Guards,
    /** the open password links of someone who enters Aegis: whoever holds one would own an account that now has power */
    revokeLinks: (userId: string) => Promise<void>,
  ): FastifyPluginAsyncZod =>
  async (app) => {
    const pre = g.can("permissions:manage");
    const uid = (req: Parameters<typeof actorOf>[0]) => actorOf(req).userId;
    app.get(
      "/admin/aegis/people",
      {
        preHandler: pre,
        schema: op(
          {
            tag,
            summary: "Who has access to Aegis",
            description: "Everyone with full access or in an access group of Aegis. Nobody else acts in Aegis outside their own company.",
            who: read,
          },
          { response: { 200: z.array(personDto) } },
        ),
      },
      (req) => aegis.people(uid(req)),
    );
    app.put(
      "/admin/aegis/people/:id",
      {
        preHandler: pre,
        schema: op(
          {
            tag,
            summary: "Set a person's access to Aegis",
            description:
              "The complete access: full (`admin`), or the access groups, whose permissions are summed. Neither: the person has no access to Aegis. `409` when it takes full access from the first account or from the last one that has it.",
            who: `${write} Full access is given, taken and changed only by who has it.`,
            effects:
              "Counts on the next request. The first access also cancels the person's open password links and asks for a second factor.",
            audit: "aegis.access.set (member, full access, groups gained and lost); none when nothing changed",
            errors: [403, 404, 409, 422],
          },
          { params: idParam, body: z.object({ admin: z.boolean(), groupIds: z.array(uuid).max(50) }), response: { 200: okSchema } },
        ),
      },
      async (req) => {
        const { first, changed, ...metadata } = await aegis.setPerson(uid(req), req.params.id, req.body);
        if (changed) {
          if (first) await revokeLinks(req.params.id);
          await audit.recordFrom(req, { action: "aegis.access.set", targetType: "user", targetId: req.params.id, metadata });
        }
        return { ok: true as const };
      },
    );

    app.get(
      "/admin/aegis/groups",
      {
        preHandler: pre,
        schema: op(
          {
            tag,
            summary: "The access groups of Aegis",
            description: "Each with its permissions and how many people are in it.",
            who: read,
          },
          { response: { 200: z.array(groupDto) } },
        ),
      },
      (req) => aegis.groups(uid(req)),
    );
    app.post(
      "/admin/aegis/groups",
      {
        preHandler: pre,
        schema: op(
          {
            tag,
            summary: "Create an access group of Aegis",
            description: "A name and the permissions it gives, in Aegis and in every organization. At most 50 groups.",
            who: write,
            audit: "aegis.group.create",
            errors: [403, 409],
          },
          { body: z.object({ name: groupName, permissions }), response: { 201: groupDto } },
        ),
      },
      async (req, reply) => {
        const r = await aegis.createGroup(uid(req), req.body);
        const metadata = { name: r.name, permissions: r.permissions };
        await audit.recordFrom(req, { action: "aegis.group.create", targetType: "aegis_group", targetId: r.id, metadata });
        return reply.status(201).send(r);
      },
    );
    app.patch(
      "/admin/aegis/groups/:id",
      {
        preHandler: pre,
        schema: op(
          {
            tag,
            summary: "Change an access group of Aegis",
            description: "Its name, or its complete set of permissions. It counts for everyone in it, on the next request.",
            who: write,
            audit: "aegis.group.update",
            errors: [403, 404, 409],
          },
          {
            params: idParam,
            body: z.object({ name: groupName.optional(), permissions: permissions.optional() }),
            response: { 200: groupDto },
          },
        ),
      },
      async (req) => {
        const { group, ...ch } = await aegis.updateGroup(uid(req), req.params.id, req.body);
        const metadata = { name: group.name, ...ch };
        await audit.recordFrom(req, { action: "aegis.group.update", targetType: "aegis_group", targetId: group.id, metadata });
        return group;
      },
    );
    app.delete(
      "/admin/aegis/groups/:id",
      {
        preHandler: pre,
        schema: op(
          {
            tag,
            summary: "Delete an access group of Aegis",
            description: "Whoever was only in this group has no access to Aegis any more.",
            who: write,
            audit: "aegis.group.delete",
            errors: [403, 404],
          },
          { params: idParam, response: { 200: okSchema } },
        ),
      },
      async (req) => {
        const metadata = await aegis.removeGroup(uid(req), req.params.id);
        await audit.recordFrom(req, { action: "aegis.group.delete", targetType: "aegis_group", targetId: req.params.id, metadata });
        return { ok: true as const };
      },
    );

    app.get(
      "/admin/aegis/company-roles",
      {
        preHandler: pre,
        schema: op(
          {
            tag,
            summary: "What each role may do in its company",
            description: "OWNER, ADMIN and MEMBER, the same in every organization. They give nothing outside it.",
            who: read,
          },
          { response: { 200: z.array(z.object({ role, permissions: z.array(z.string()) })) } },
        ),
      },
      (req) => aegis.companyRoles(uid(req)),
    );
    app.put(
      "/admin/aegis/company-roles/:role",
      {
        preHandler: pre,
        schema: op(
          {
            tag,
            summary: "Change what a role may do in its company",
            description: "The complete set of permissions of the role, in every organization. Counts on the next request.",
            who: write,
            audit: "aegis.company_role.set; none when nothing changed",
            errors: [403],
          },
          {
            params: z.object({ role }),
            body: z.object({ permissions: z.array(z.enum(ORG_PERMISSIONS)).max(ORG_PERMISSIONS.length) }),
            response: { 200: okSchema },
          },
        ),
      },
      async (req) => {
        const ch = await aegis.setCompanyRole(uid(req), req.params.role, req.body.permissions);
        const metadata = { role: req.params.role, ...ch };
        if (ch.added.length || ch.removed.length)
          await audit.recordFrom(req, {
            action: "aegis.company_role.set",
            targetType: "company_role",
            targetId: req.params.role,
            metadata,
          });
        return { ok: true as const };
      },
    );
  };
