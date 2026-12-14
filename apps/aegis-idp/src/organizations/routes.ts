import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import { z } from "zod";
import type { AuditService } from "../audit";
import { actorOf } from "../common/auth";
import type { Guards } from "../common/guards";
import { op } from "../common/openapi";
import { idParam, okSchema } from "../common/schemas";
import type { OrganizationsService } from "./contract";
import { changeRoleBody, createOrgBody, entitlementParams, memberDto, memberParams, orgDto, updateOrgBody } from "./schemas";

const staff = "Platform OWNER or ADMIN.";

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
              "Platform staff see every organization; everyone else sees only the organizations where they are an active member.",
            who: "Any authenticated user (scoped to their memberships).",
          },
          { response: { 200: z.array(orgDto) } },
        ),
      },
      (req) => orgs.list(actorOf(req).userId),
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
            description: "Lists memberships with the user's email and name.",
            who: "Platform staff, or an active member of that organization.",
            errors: [404],
          },
          { params: idParam, response: { 200: z.array(memberDto) } },
        ),
      },
      (req) => orgs.listMembers(actorOf(req).userId, req.params.id),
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
              "Returns application ids. A member can only receive app roles for entitled applications (enforced by composite foreign keys).",
            who: "Platform staff, or an active member of that organization.",
            errors: [404],
          },
          { params: idParam, response: { 200: z.array(z.string().uuid()) } },
        ),
      },
      (req) => orgs.listEntitlements(actorOf(req).userId, req.params.id),
    );

    for (const [method, on] of [
      ["put", true],
      ["delete", false],
    ] as const) {
      app[method](
        "/admin/orgs/:id/apps/:appId",
        {
          preHandler: pre,
          schema: op(
            {
              tag: "Entitlements",
              summary: on ? "Entitle an organization to an application" : "Remove an application entitlement",
              description: on
                ? "Idempotent. After this, org OWNERs/ADMINs can assign the application's roles to members."
                : "Idempotent. Removing the entitlement also deletes every member's access to that application in this org (cascade).",
              who: staff,
              effects: on ? undefined : "Deletes all AppAccess rows of the org for that application. Refresh tokens fail on next use.",
              audit: on ? "org.entitlement.add" : "org.entitlement.remove",
              errors: [404],
            },
            { params: entitlementParams, response: { 200: okSchema } },
          ),
        },
        async (req) => {
          await orgs.setEntitlement(actorOf(req).userId, req.params.id, req.params.appId, on);
          await audit.recordFrom(req, {
            action: on ? "org.entitlement.add" : "org.entitlement.remove",
            orgId: req.params.id,
            targetType: "application",
            targetId: req.params.appId,
          });
          return { ok: true as const };
        },
      );
    }
  };
