import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import { z } from "zod";
import type { AuditService } from "../audit";
import { actorOf } from "../common/auth";
import type { Guards } from "../common/guards";
import { op } from "../common/openapi";
import { idParam, okSchema, resourcePath, uuid } from "../common/schemas";
import type { AuthorizationService } from "./contract";
import {
  accessDto,
  accessParams,
  createPermissionBody,
  createRoleBody,
  grantsResult,
  matrixBody,
  matrixResult,
  permissionDto,
  roleDto,
  rolePermParams,
  setAccessBody,
  setGrantsBody,
  updateRoleBody,
} from "./schemas";

type RoleRow = {
  id: string;
  applicationId: string;
  name: string;
  delegable: boolean;
  permissions: { permissionId: string }[];
};
const roleView = (r: RoleRow) => ({
  id: r.id,
  applicationId: r.applicationId,
  name: r.name,
  delegable: r.delegable,
  permissionIds: r.permissions.map((p) => p.permissionId),
});
const writer = "catalog:manage in Aegis.";
const catalogRead = "Who works with applications or with access in Aegis, or an org OWNER/ADMIN (they need the catalog to assign roles).";

export const authorizationRoutes =
  (az: AuthorizationService, audit: AuditService, g: Guards): FastifyPluginAsyncZod =>
  async (app) => {
    const pre = g.session;
    const uid = (req: Parameters<typeof actorOf>[0]) => actorOf(req).userId;

    app.post(
      "/admin/apps/:id/roles",
      {
        preHandler: pre,
        schema: op(
          {
            tag: "Roles",
            summary: "Create a role",
            description:
              "Roles are defined per application (global to the app, not per org). `delegable=true` lets org ADMINs assign the role; otherwise only org OWNERs can.",
            who: writer,
            audit: "role.create",
            errors: [404, 409],
          },
          { params: idParam, body: createRoleBody, response: { 201: roleDto } },
        ),
      },
      async (req, reply) => {
        const r = await az.createRole(uid(req), req.params.id, req.body);
        await audit.recordFrom(req, {
          action: "role.create",
          targetType: "role",
          targetId: r.id,
          applicationId: req.params.id,
          metadata: { name: r.name },
        });
        return reply.status(201).send(roleView(r));
      },
    );
    app.get(
      "/admin/apps/:id/roles",
      {
        preHandler: pre,
        schema: op(
          {
            tag: "Roles",
            summary: "List an application's roles",
            description: "Returns roles with their permission ids.",
            who: catalogRead,
            errors: [404],
          },
          { params: idParam, response: { 200: z.array(roleDto) } },
        ),
      },
      async (req) => (await az.listRoles(uid(req), req.params.id)).map(roleView),
    );
    app.patch(
      "/admin/roles/:id",
      {
        preHandler: pre,
        schema: op(
          {
            tag: "Roles",
            summary: "Update a role",
            description: "Renames a role or changes its `delegable` flag.",
            who: writer,
            effects: "Takes effect for new tokens; existing tokens keep their claims until refresh.",
            audit: "role.update",
            errors: [404, 409],
          },
          { params: idParam, body: updateRoleBody, response: { 200: roleDto } },
        ),
      },
      async (req) => {
        const r = await az.updateRole(uid(req), req.params.id, req.body);
        await audit.recordFrom(req, {
          action: "role.update",
          targetType: "role",
          targetId: r.id,
          applicationId: r.applicationId,
          metadata: req.body,
        });
        return roleView(r);
      },
    );
    app.delete(
      "/admin/roles/:id",
      {
        preHandler: pre,
        schema: op(
          {
            tag: "Roles",
            summary: "Delete a role",
            description: "Deletes the role and removes it from every member that held it.",
            who: writer,
            effects: "Cascades to role-permission and member-role links.",
            audit: "role.delete",
            errors: [404],
          },
          { params: idParam, response: { 200: okSchema } },
        ),
      },
      async (req) => {
        const { applicationId } = await az.deleteRole(uid(req), req.params.id);
        await audit.recordFrom(req, { action: "role.delete", targetType: "role", targetId: req.params.id, applicationId });
        return { ok: true as const };
      },
    );
    for (const [method, on] of [
      ["put", true],
      ["delete", false],
    ] as const) {
      app[method](
        "/admin/roles/:id/permissions/:permissionId",
        {
          preHandler: pre,
          schema: op(
            {
              tag: "Roles",
              summary: on ? "Add a permission to a role" : "Remove a permission from a role",
              description: on
                ? "Idempotent. The permission must belong to the same application as the role (`422` otherwise; the database also enforces it)."
                : "Idempotent.",
              who: writer,
              effects: "Applies to tokens issued or refreshed afterwards.",
              audit: on ? "role.permission.add" : "role.permission.remove",
              errors: [404, ...(on ? [422] : [])],
            },
            { params: rolePermParams, response: { 200: okSchema } },
          ),
        },
        async (req) => {
          await az.setRolePermission(uid(req), req.params.id, req.params.permissionId, on);
          await audit.recordFrom(req, {
            action: on ? "role.permission.add" : "role.permission.remove",
            targetType: "role",
            targetId: req.params.id,
            metadata: { permissionId: req.params.permissionId },
          });
          return { ok: true as const };
        },
      );
    }

    app.put(
      "/admin/apps/:id/role-permissions",
      {
        preHandler: pre,
        schema: op(
          {
            tag: "Roles",
            summary: "Save the role x permission matrix",
            description:
              "Sets the exact permission set of every listed role of this application, all or nothing, in one transaction. Roles not listed are untouched. A role or permission of another application is `422` and nothing is written.",
            who: writer,
            effects: "Applies to tokens issued or refreshed afterwards.",
            audit: "role.permissions.set (one event per save, with what each role gained and lost; none when nothing changed)",
            errors: [404, 422],
          },
          { params: idParam, body: matrixBody, response: { 200: matrixResult } },
        ),
      },
      async (req) => {
        const changes = await az.setMatrix(uid(req), req.params.id, req.body.roles);
        if (changes.length)
          await audit.recordFrom(req, {
            action: "role.permissions.set",
            targetType: "application",
            targetId: req.params.id,
            metadata: { changes: changes.map((c) => ({ role: c.role, added: c.addedKeys, removed: c.removedKeys })) },
          });
        return { changes: changes.map((c) => ({ roleId: c.roleId, added: c.added, removed: c.removed })) };
      },
    );

    app.post(
      "/admin/apps/:id/permissions",
      {
        preHandler: pre,
        schema: op(
          {
            tag: "Permissions",
            summary: "Create a permission",
            description:
              "Permission key is `<app-slug>:<resource>:<action>`, derived from the immutable application slug. `resource` and `action` match `^[a-z][a-z0-9_-]*$`. No wildcards. Aegis never interprets what a permission means.",
            who: writer,
            audit: "permission.create",
            errors: [404, 409],
          },
          { params: idParam, body: createPermissionBody, response: { 201: permissionDto } },
        ),
      },
      async (req, reply) => {
        const p = await az.createPermission(uid(req), req.params.id, req.body);
        await audit.recordFrom(req, {
          action: "permission.create",
          targetType: "permission",
          targetId: p.id,
          applicationId: req.params.id,
          metadata: { key: p.key },
        });
        return reply.status(201).send(p);
      },
    );
    app.get(
      "/admin/apps/:id/permissions",
      {
        preHandler: pre,
        schema: op(
          {
            tag: "Permissions",
            summary: "List an application's permissions",
            description: "Returns permissions with their full keys.",
            who: catalogRead,
            errors: [404],
          },
          { params: idParam, response: { 200: z.array(permissionDto) } },
        ),
      },
      (req) => az.listPermissions(uid(req), req.params.id),
    );
    app.delete(
      "/admin/permissions/:id",
      {
        preHandler: pre,
        schema: op(
          {
            tag: "Permissions",
            summary: "Delete a permission",
            description: "Removes the permission from every role that included it.",
            who: writer,
            audit: "permission.delete",
            errors: [404],
          },
          { params: idParam, response: { 200: okSchema } },
        ),
      },
      async (req) => {
        const { applicationId } = await az.deletePermission(uid(req), req.params.id);
        await audit.recordFrom(req, { action: "permission.delete", targetType: "permission", targetId: req.params.id, applicationId });
        return { ok: true as const };
      },
    );

    app.post(
      "/admin/apps/:id/permissions/delete",
      {
        preHandler: pre,
        schema: op(
          {
            tag: "Permissions",
            summary: "Delete permissions in bulk",
            description:
              "Deletes the listed permissions, or a whole resource branch: `resource: panel` takes `panel` and `panel.alerts` (not `panelx`). In one transaction; roles lose them too.",
            who: writer,
            audit: "permission.delete_many (the keys)",
            errors: [400, 404, 422],
          },
          {
            params: idParam,
            body: z
              .object({ permissionIds: z.array(uuid).min(1).max(500).optional(), resource: resourcePath.optional() })
              .refine((b) => b.permissionIds || b.resource, "give permissionIds or resource"),
            response: { 200: z.object({ deleted: z.array(z.string()) }) },
          },
        ),
      },
      async (req) => {
        const deleted = await az.deletePermissions(uid(req), req.params.id, req.body);
        await audit.recordFrom(req, {
          action: "permission.delete_many",
          targetType: "application",
          targetId: req.params.id,
          metadata: { keys: deleted, ...(req.body.resource ? { resource: req.body.resource } : {}) },
        });
        return { deleted };
      },
    );
    app.post(
      "/admin/apps/:id/roles/delete",
      {
        preHandler: pre,
        schema: op(
          {
            tag: "Roles",
            summary: "Delete roles in bulk",
            description: "Deletes the listed roles of the app; members and access groups lose them.",
            who: writer,
            audit: "role.delete_many (the names)",
            errors: [404, 422],
          },
          {
            params: idParam,
            body: z.object({ roleIds: z.array(uuid).min(1).max(200) }),
            response: { 200: z.object({ deleted: z.array(z.string()) }) },
          },
        ),
      },
      async (req) => {
        const deleted = await az.deleteRoles(uid(req), req.params.id, req.body.roleIds);
        await audit.recordFrom(req, {
          action: "role.delete_many",
          targetType: "application",
          targetId: req.params.id,
          metadata: { roles: deleted },
        });
        return { deleted };
      },
    );

    const memberApps = z.object({ id: uuid, memberId: uuid });
    app.get(
      "/admin/orgs/:id/members/:memberId/apps",
      {
        preHandler: pre,
        schema: op(
          {
            tag: "Members",
            summary: "List a member's application access",
            description:
              "Per application the member may use: the roles and permissions given to them, and the access groups that open it. The access is the sum.",
            who: "Who sees every organization in Aegis, or an active member of that organization.",
            errors: [404],
          },
          { params: memberApps, response: { 200: z.array(accessDto) } },
        ),
      },
      (req) => az.listAccess(uid(req), req.params.id, req.params.memberId),
    );
    app.put(
      "/admin/orgs/:id/members/:memberId/apps/:appId",
      {
        preHandler: pre,
        schema: op(
          {
            tag: "Members",
            summary: "Set a member's roles in an application",
            description:
              "Replaces the member's role set for one application and creates the access record if needed (an empty list grants access without roles). Delegation is evaluated on the **difference**: an org ADMIN may only add or remove `delegable` roles, and may not touch an OWNER's access. The organization must be entitled to the application (`403` otherwise); a role of another application is `422`. Access to Aegis gives no access to applications.",
            who: "Org OWNER, org ADMIN (delegable roles, not OWNERs' access), whoever holds the permission in Aegis.",
            effects: "Changes apply to tokens at the next refresh.",
            audit: "app_access.set (app slug, member email, roles added and removed by name)",
            errors: [404, 422],
          },
          { params: accessParams, body: setAccessBody, response: { 200: okSchema } },
        ),
      },
      async (req) => {
        const ch = await az.setAccess(uid(req), req.params.id, req.params.memberId, req.params.appId, req.body.roleIds);
        await audit.recordFrom(req, {
          action: "app_access.set",
          orgId: req.params.id,
          applicationId: req.params.appId,
          targetType: "org_member",
          targetId: req.params.memberId,
          metadata: {
            applicationId: req.params.appId,
            app: ch.app,
            member: ch.member,
            rolesAdded: ch.rolesAdded,
            rolesRemoved: ch.rolesRemoved,
            roleIds: req.body.roleIds,
          },
        });
        return { ok: true as const };
      },
    );
    app.put(
      "/admin/orgs/:id/members/:memberId/apps/:appId/permissions",
      {
        preHandler: pre,
        schema: op(
          {
            tag: "Members",
            summary: "Set a member's direct permission grants in an application",
            description:
              "Replaces the member's direct grants for one application: permissions on top of their roles (grants only, never removals). Creates the access record if needed. Only an org OWNER or whoever holds the permission in Aegis: a single permission has no `delegable` flag. The organization must be entitled to the application (`403` otherwise); a permission of another application is `422`.",
            who: "Org OWNER, whoever holds the permission in Aegis.",
            effects: "Changes apply to tokens at the next refresh.",
            audit:
              "app_access.grants.set (app slug, member email, permission keys added and removed, and the resulting set); none when nothing changed",
            errors: [404, 422],
          },
          { params: accessParams, body: setGrantsBody, response: { 200: grantsResult } },
        ),
      },
      async (req) => {
        const ch = await az.setGrants(uid(req), req.params.id, req.params.memberId, req.params.appId, req.body.permissionIds);
        if (ch.added.length || ch.removed.length)
          await audit.recordFrom(req, {
            action: "app_access.grants.set",
            orgId: req.params.id,
            applicationId: req.params.appId,
            targetType: "org_member",
            targetId: req.params.memberId,
            metadata: {
              applicationId: req.params.appId,
              app: ch.app,
              member: ch.member,
              added: ch.added,
              removed: ch.removed,
              now: ch.now,
            },
          });
        return { added: ch.added, removed: ch.removed, now: ch.now };
      },
    );
    app.delete(
      "/admin/orgs/:id/members/:memberId/apps/:appId",
      {
        preHandler: pre,
        schema: op(
          {
            tag: "Members",
            summary: "Remove a member's access to an application",
            description:
              "Removes all roles, the direct grants and the access record. Same delegation rules as setting roles; dropping direct grants also needs an org OWNER or whoever holds the permission in Aegis.",
            who: "Org OWNER, org ADMIN (delegable roles only), whoever holds the permission in Aegis.",
            audit: "app_access.remove (app slug, member email, roles and direct grants lost)",
            errors: [404],
          },
          { params: accessParams, response: { 200: okSchema } },
        ),
      },
      async (req) => {
        const ch = await az.removeAccess(uid(req), req.params.id, req.params.memberId, req.params.appId);
        await audit.recordFrom(req, {
          action: "app_access.remove",
          orgId: req.params.id,
          applicationId: req.params.appId,
          targetType: "org_member",
          targetId: req.params.memberId,
          metadata: {
            applicationId: req.params.appId,
            app: ch.app,
            member: ch.member,
            rolesRemoved: ch.rolesRemoved,
            grantsRemoved: ch.grantsRemoved,
          },
        });
        return { ok: true as const };
      },
    );
  };
