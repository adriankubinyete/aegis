import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import { z } from "zod";
import type { AuditService } from "../audit";
import { actorOf } from "../common/auth";
import type { Guards } from "../common/guards";
import { op } from "../common/openapi";
import { pageOf, pageQuery, sortQuery } from "../common/paging";
import { idParam, okSchema, uuid } from "../common/schemas";
import type { OrganizationsService } from "./contract";
import { changeRoleBody, createOrgBody, entitlementParams, memberDto, memberParams, orgDto, updateOrgBody } from "./schemas";

const staff = "Platform OWNER or ADMIN.";

/** the entitlement routes' docs: on (PUT) and off (DELETE) */
const ENTITLE = {
  on: {
    summary: "Entitle an organization to an application",
    description: "Idempotent. After this, org OWNERs/ADMINs can assign the application's roles to members.",
    effects: undefined,
    audit: "org.entitlement.add",
    errors: [404],
  },
  off: {
    summary: "Remove an application entitlement",
    description:
      "Idempotent. Removing the entitlement also deletes every member's access to that application in this org (cascade). The Aegis application itself cannot be removed from any org (409).",
    effects: "Deletes all AppAccess rows of the org for that application. Refresh tokens fail on next use.",
    audit: "org.entitlement.remove",
    errors: [404, 409],
  },
};

export const organizationsRoutes =
  (orgs: OrganizationsService, audit: AuditService, g: Guards): FastifyPluginAsyncZod =>
  async (app) => {
    const pre = g.session;

    app.post(
      "/admin/orgs",
      {
        preHandler: pre,
        schema: op(
          {
            tag: "Organizations",
            summary: "Create a client organization",
            description:
              "Creates a CLIENT organization. There is exactly one PLATFORM organization (Falevox); it is created at bootstrap and cannot be duplicated. The new org has no members, no entitlements and `requireMfa=false`.",
            who: staff,
            audit: "org.create",
            errors: [409],
          },
          { body: createOrgBody, response: { 201: orgDto } },
        ),
      },
      async (req, reply) => {
        const o = await orgs.create(actorOf(req).userId, req.body);
        await audit.recordFrom(req, {
          action: "org.create",
          orgId: o.id,
          targetType: "organization",
          targetId: o.id,
          metadata: { slug: o.slug },
        });
        return reply.status(201).send(o);
      },
    );

    app.get(
      "/admin/orgs",
      {
        preHandler: pre,
        schema: op(
          {
            tag: "Organizations",
            summary: "List organizations",
            description:
              "Platform staff see every organization; everyone else sees only the organizations where they are an active member. By slug, keyset paged (`limit`, `cursor`); `q` searches slug and name.",
            who: "Any authenticated user (scoped to their memberships).",
            errors: [400],
          },
          {
            querystring: pageQuery.extend({
              ...sortQuery(["slug", "name", "createdAt"] as const, "slug", "asc").shape,
              status: z.enum(["ACTIVE", "SUSPENDED"]).optional(),
              kind: z.enum(["PLATFORM", "CLIENT"]).optional(),
              orgId: uuid.optional().describe("only this organization, when the caller can see it"),
              managedBy: uuid.optional().describe("only organizations this application manages through /v1"),
            }),
            response: { 200: pageOf(orgDto) },
          },
        ),
      },
      (req) => orgs.list(actorOf(req).userId, req.query),
    );

    app.get(
      "/admin/orgs/:id",
      {
        preHandler: pre,
        schema: op(
          {
            tag: "Organizations",
            summary: "Get an organization",
            description: "Returns one organization.",
            who: "Platform staff, or an active member of that organization. Others get `404`.",
            errors: [404],
          },
          { params: idParam, response: { 200: orgDto } },
        ),
      },
      async (req) => {
        await orgs.assertCanRead(actorOf(req).userId, req.params.id);
        return orgs.mustGet(req.params.id);
      },
    );

    app.patch(
      "/admin/orgs/:id",
      {
        preHandler: pre,
        schema: op(
          {
            tag: "Organizations",
            summary: "Update an organization",
            description:
              "Changes `name` and/or the organization MFA policy `requireMfa`. With `requireMfa=true`, every member must sign in with a passkey to obtain tokens for this org.",
            who: "The organization's OWNER, or platform OWNER/ADMIN. Org ADMINs cannot.",
            effects: "MFA policy applies to new authorizations immediately.",
            audit: "org.update",
            errors: [404],
          },
          { params: idParam, body: updateOrgBody, response: { 200: orgDto } },
        ),
      },
      async (req) => {
        const o = await orgs.update(actorOf(req).userId, req.params.id, req.body);
        await audit.recordFrom(req, { action: "org.update", orgId: o.id, targetType: "organization", targetId: o.id, metadata: req.body });
        return o;
      },
    );

    app.get(
      "/admin/orgs/:id/members",
      {
        preHandler: pre,
        schema: op(
          {
            tag: "Members",
            summary: "List members of an organization",
            description:
              "Lists memberships with the user's email and name, by join date, keyset paged (`limit`, `cursor`). `q` searches email and name. Filters, combined: `custom=true` (direct permission grants), `orgRole`, `status`, `appId` (access to that application), `attention` (no second factor, or no application).",
            who: "Platform staff, or an active member of that organization. `attention` needs members:manage there.",
            errors: [400, 403, 404],
          },
          {
            params: idParam,
            querystring: pageQuery.extend({
              custom: z.enum(["true"]).optional().describe("only members with direct grants"),
              orgRole: z.enum(["OWNER", "ADMIN", "MEMBER"]).optional().describe("only this role in the organization"),
              status: z.enum(["ACTIVE", "SUSPENDED"]).optional().describe("only this membership status"),
              appId: uuid.optional().describe("only members with access to this application"),
              attention: z
                .enum(["no_factor", "no_app"])
                .optional()
                .describe("only active people with no second factor, or with no application; needs members:manage"),
            }),
            response: { 200: pageOf(memberDto) },
          },
        ),
      },
      (req) => orgs.listMembers(actorOf(req).userId, req.params.id, { ...req.query, custom: req.query.custom === "true" }),
    );

    app.patch(
      "/admin/orgs/:id/members/:memberId",
      {
        preHandler: pre,
        schema: op(
          {
            tag: "Members",
            summary: "Change a member's organization role",
            description:
              "Sets the member's `orgRole` (OWNER, ADMIN, MEMBER). Last-owner protection: the only active OWNER cannot be demoted (`403`).",
            who: "Org OWNER, or platform staff for client orgs. Org ADMINs cannot change organization roles.",
            audit: "org.member.role_change",
            errors: [404],
          },
          { params: memberParams, body: changeRoleBody, response: { 200: memberDto } },
        ),
      },
      async (req) => {
        const m = await orgs.changeRole(actorOf(req).userId, req.params.id, req.params.memberId, req.body.orgRole);
        await audit.recordFrom(req, {
          action: "org.member.role_change",
          orgId: m.orgId,
          targetType: "org_member",
          targetId: m.id,
          metadata: { orgRole: m.orgRole },
        });
        return m;
      },
    );

    app.get(
      "/admin/orgs/:id/apps",
      {
        preHandler: pre,
        schema: op(
          {
            tag: "Entitlements",
            summary: "List the applications an organization is entitled to",
            description:
              "The entitled applications, by name, with what a member needs to show them (the catalog itself is staff-only). A member can only receive app roles for entitled applications (enforced by composite foreign keys).",
            who: "Platform staff, or an active member of that organization.",
            errors: [404],
          },
          {
            params: idParam,
            response: {
              200: z.array(
                z.object({
                  id: uuid,
                  slug: z.string(),
                  name: z.string(),
                  iconUrl: z.string().nullable(),
                  provisioning: z.boolean().describe("the application can manage organizations (staff switched it on)"),
                  managed: z.boolean().describe("it manages this one"),
                  suspendedByApp: z.boolean().describe("the application closed this organization for itself"),
                }),
              ),
            },
          },
        ),
      },
      (req) => orgs.listEntitlements(actorOf(req).userId, req.params.id),
    );

    app.put(
      "/admin/orgs/:id/apps/:appId/management",
      {
        preHandler: pre,
        schema: op(
          {
            tag: "Entitlements",
            summary: "Let an application manage an organization",
            description:
              "With `managed: true` the application's server adds, changes and removes this organization's people through `/v1` (its own roles only). The application must have provisioning on. Never the platform org.",
            who: staff,
            effects: "Turning it off stops the application at once, and its pending invitations here no longer work.",
            audit: "org.app.managed, org.app.unmanaged",
            errors: [404, 409],
          },
          { params: entitlementParams, body: z.object({ managed: z.boolean() }), response: { 200: okSchema } },
        ),
      },
      async (req) => {
        await orgs.setManaged(actorOf(req).userId, req.params.id, req.params.appId, req.body.managed);
        await audit.recordFrom(req, {
          action: req.body.managed ? "org.app.managed" : "org.app.unmanaged",
          orgId: req.params.id,
          targetType: "application",
          targetId: req.params.appId,
        });
        return { ok: true as const };
      },
    );

    for (const [method, on, doc] of [
      ["put", true, ENTITLE.on],
      ["delete", false, ENTITLE.off],
    ] as const) {
      app[method](
        "/admin/orgs/:id/apps/:appId",
        {
          preHandler: pre,
          schema: op(
            {
              tag: "Entitlements",
              ...doc,
              who: staff,
            },
            { params: entitlementParams, response: { 200: okSchema } },
          ),
        },
        async (req) => {
          await orgs.setEntitlement(actorOf(req).userId, req.params.id, req.params.appId, on);
          await audit.recordFrom(req, {
            action: doc.audit,
            orgId: req.params.id,
            targetType: "application",
            targetId: req.params.appId,
          });
          return { ok: true as const };
        },
      );
    }
  };
