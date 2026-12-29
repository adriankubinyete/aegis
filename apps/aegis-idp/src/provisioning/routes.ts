import type { FastifyReply, FastifyRequest } from "fastify";
import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import { z } from "zod";
import type { AuditInput, AuditService } from "../audit";
import type { Brand } from "../common/brand";
import { unauthorized, unprocessable } from "../common/errors";
import type { Mailer } from "../common/mailer";
import { op as baseOp, type Meta, type Parts } from "../common/openapi";
import { uuid } from "../common/schemas";
import { type CredentialsService, deliverPasswordLink } from "../credentials";
import type { Application } from "../database";
import { deliverInvite, type InvitationsService } from "../invitations";
import type { OidcService } from "../oidc";
import type { AddResult, ProvisioningService } from "./contract";
import {
  addMemberBody,
  addMemberOut,
  createOrgBody,
  inviteParams,
  linkBody,
  linkOut,
  memberParams,
  memberView,
  orgParams,
  orgsQuery,
  orgView,
  pageIn,
  pageOut,
  updateMemberBody,
  updateOrgBody,
} from "./schemas";

declare module "fastify" {
  interface FastifyRequest {
    /** the application calling /v1, and the person it says it acts for */
    appClient?: { app: Application; onBehalfOf: string | null };
  }
}
export type ProvisioningDeps = {
  prov: ProvisioningService;
  oidc: OidcService;
  audit: AuditService;
  credentials: CredentialsService;
  invitations: InvitationsService;
  mailer: Mailer | null;
  issuer: string;
  brandOf: (clientId: string) => Promise<Brand | null>;
};
const who =
  "An application with provisioning on, with its own token (`grant_type=client_credentials`), inside the organizations it manages.";
const op = <P extends Parts>(m: Omit<Meta, "tag" | "who" | "auth">, parts: P) =>
  baseOp({ ...m, tag: "Provisioning", who, auth: "app", errors: [...(m.errors ?? []), 429] }, parts);
/** requests per minute of one application, whatever server they come from */
const RATE = 600;

/** `/v1`: an application's server manages its organizations and their people. */
export const provisioningRoutes =
  (d: ProvisioningDeps): FastifyPluginAsyncZod =>
  async (app) => {
    const { prov, oidc, audit, credentials, invitations } = d;

    const authenticate = async (req: FastifyRequest, reply: FastifyReply) => {
      const token = /^Bearer (.+)$/i.exec(req.headers.authorization ?? "")?.[1];
      const client = token ? await oidc.provisioningClient(token) : null;
      if (!client) {
        reply.header("www-authenticate", 'Bearer error="invalid_token"');
        throw unauthorized("A valid application token is required");
      }
      req.appClient = { app: client, onBehalfOf: null };
      const person = req.headers["aegis-on-behalf-of"];
      if (person === undefined || req.method === "GET") return;
      const id = uuid.safeParse(person);
      if (!id.success) throw unprocessable("Aegis-On-Behalf-Of must be a user id");
      await prov.assertOnBehalf(client, id.data);
      req.appClient.onBehalfOf = id.data;
      req.logActorId = id.data;
    };
    const appOf = (req: FastifyRequest) => {
      if (!req.appClient) throw unauthorized();
      return req.appClient.app;
    };
    const route = {
      preHandler: authenticate,
      config: {
        rateLimit: {
          max: RATE,
          timeWindow: "1 minute",
          hook: "preHandler" as const, // after the token: the key is the application, not the address
          keyGenerator: (req: FastifyRequest) => `v1:${req.appClient?.app.id ?? req.ip}`,
        },
      },
    };
    /** every event says which application acted and, when it said so, for whom; it shows in the application's own audit */
    const record = (req: FastifyRequest, e: Omit<AuditInput, "actorId" | "requestId" | "actorAppId" | "applicationId">) =>
      audit.record({
        ...e,
        actorId: req.appClient?.onBehalfOf ?? null,
        actorAppId: appOf(req).id,
        applicationId: appOf(req).id,
        requestId: req.id,
      });
    const activation = async (req: FastifyRequest, userId: string, email: string, how: "email" | "link", orgId: string) => {
      const l = await credentials.createLink(userId);
      const r = await deliverPasswordLink({ ...d, log: app.log }, email, l, how, false, await d.brandOf(appOf(req).clientId));
      await record(req, {
        action: "user.password_link",
        orgId,
        targetType: "user",
        targetId: userId,
        metadata: { kind: l.kind, delivery: r.emailed ? "email" : "link" },
      });
      return r;
    };

    const NOTHING_SENT = { emailed: false, link: null };
    /** Adding someone who has an account: the invitation goes out once; a repeated call only names it. */
    const invited = async (req: FastifyRequest, r: Extract<AddResult, { status: "invited" }>, how: "email" | "link", roles: string[]) => {
      const orgId = (req.params as { id: string }).id;
      const s = r.link
        ? await deliverInvite(
            { inv: invitations, ...d, log: app.log },
            how,
            r.email,
            r.orgName,
            r.link,
            await d.brandOf(appOf(req).clientId),
          )
        : NOTHING_SENT;
      if (r.link)
        await record(req, {
          action: "invitation.create",
          orgId,
          targetType: "invitation",
          targetId: r.invitationId,
          metadata: { email: r.email, roles: appOf(req).kind === "INTEGRATED" ? [] : roles, emailed: s.emailed },
        });
      return { status: r.status, user_id: null, invitation_id: r.invitationId, roles: null, emailed: s.emailed, link: s.link };
    };
    /** Adding a new person, or someone already in the organization. */
    const joined = async (
      req: FastifyRequest,
      orgId: string,
      { member, memberId, ...r }: Exclude<AddResult, { status: "invited" }>,
      how: "email" | "link",
    ) => {
      const target = { orgId, targetType: "org_member", targetId: memberId };
      const made = r.status === "created";
      if (made) {
        await record(req, {
          action: "user.create",
          orgId,
          targetType: "user",
          targetId: member.user_id,
          metadata: { email: member.email },
        });
        await record(req, { action: "org.member.add", ...target, metadata: { member: member.email, orgRole: "MEMBER" } });
      }
      if (made || r.changed)
        await record(req, {
          action: "app_access.set",
          ...target,
          metadata: { app: appOf(req).slug, member: member.email, rolesAdded: member.roles, rolesRemoved: [] },
        });
      const s = made ? await activation(req, member.user_id, member.email, how, orgId) : NOTHING_SENT;
      return { status: r.status, user_id: member.user_id, invitation_id: null, roles: member.roles, emailed: s.emailed, link: s.link };
    };

    app.get(
      "/v1/roles",
      {
        ...route,
        schema: op(
          {
            summary: "List your application's roles",
            description: "The names to use in `roles`, with their permissions. Empty for an `INTEGRATED` application.",
          },
          { response: { 200: z.object({ items: z.array(z.object({ name: z.string(), permissions: z.array(z.string()) })) }) } },
        ),
      },
      async (req) => ({ items: await prov.roles(appOf(req)) }),
    );
    app.get(
      "/v1/orgs",
      {
        ...route,
        schema: op(
          {
            summary: "List the organizations you manage",
            description:
              "Oldest first, keyset paged (`limit`, `cursor`). `external_ref` finds one by your own id; `q` searches name and slug.",
          },
          { querystring: orgsQuery, response: { 200: pageOut(orgView) } },
        ),
      },
      (req) => prov.listOrgs(appOf(req), req.query),
    );
    app.get(
      "/v1/orgs/:id",
      {
        ...route,
        schema: op(
          { summary: "Get an organization", description: "One organization you manage.", errors: [404] },
          { params: orgParams, response: { 200: orgView } },
        ),
      },
      (req) => prov.getOrg(appOf(req), req.params.id),
    );
    app.post(
      "/v1/orgs",
      {
        ...route,
        schema: op(
          {
            summary: "Create an organization",
            description:
              "Creates it already released to your application and managed by it. Safe to repeat: the same `external_ref` answers `200` with the organization that exists, unchanged.",
            audit: "org.create",
            errors: [409, 422],
          },
          { body: createOrgBody, response: { 200: orgView, 201: orgView } },
        ),
      },
      async (req, reply) => {
        const { org, created } = await prov.createOrg(appOf(req), req.body);
        if (created)
          await record(req, {
            action: "org.create",
            orgId: org.id,
            targetType: "organization",
            targetId: org.id,
            metadata: { slug: org.slug, externalRef: org.external_ref },
          });
        return reply.status(created ? 201 : 200).send(org);
      },
    );
    app.patch(
      "/v1/orgs/:id",
      {
        ...route,
        schema: op(
          {
            summary: "Rename, close or open an organization",
            description:
              "`active: false` closes it for your application only. `name` changes only an organization your application created (`403`).",
            effects: "Closing revokes the refresh tokens of your application in this org.",
            audit: "org.update, org.app.suspend, org.app.unsuspend",
            errors: [404, 422],
          },
          { params: orgParams, body: updateOrgBody, response: { 200: orgView } },
        ),
      },
      async (req) => {
        const client = appOf(req);
        const org = await prov.updateOrg(client, req.params.id, req.body);
        const target = { orgId: org.id, targetType: "organization", targetId: org.id };
        if (req.body.name !== undefined) await record(req, { action: "org.update", ...target, metadata: { name: org.name } });
        if (req.body.active === false) await oidc.revoke({ orgId: org.id, applicationId: client.id });
        if (req.body.active !== undefined)
          await record(req, {
            action: req.body.active ? "org.app.unsuspend" : "org.app.suspend",
            ...target,
            metadata: { app: client.slug },
          });
        return org;
      },
    );

    app.get(
      "/v1/orgs/:id/members",
      {
        ...route,
        schema: op(
          {
            summary: "List the people with access to your application",
            description:
              "Oldest first, keyset paged. `q` searches email and name. Members without access to your application are not listed.",
            errors: [404],
          },
          { params: orgParams, querystring: pageIn, response: { 200: pageOut(memberView) } },
        ),
      },
      (req) => prov.listMembers(appOf(req), req.params.id, req.query),
    );
    app.post(
      "/v1/orgs/:id/members",
      {
        ...route,
        schema: op(
          {
            summary: "Add a person",
            description:
              "By email. `201 created`: there was no account; it waits for activation, with the link in the answer or emailed. `202 invited`: the person has an account, so they must accept the invitation. `200 member`: already in the organization; without access to your application they get it now, with access nothing changes (use PATCH for roles). Safe to repeat: no second account, invitation or mail. `roles` may be left out: the person enters without a role. Everyone enters as a plain MEMBER of the organization in Aegis.",
            audit: "user.create, org.member.add, app_access.set, invitation.create, user.password_link",
            errors: [404, 409, 422],
          },
          { params: orgParams, body: addMemberBody, response: { 200: addMemberOut, 201: addMemberOut, 202: addMemberOut } },
        ),
      },
      async (req, reply) => {
        const { delivery: how, ...person } = req.body;
        const r = await prov.addMember(appOf(req), req.params.id, person);
        return r.status === "invited"
          ? reply.status(202).send(await invited(req, r, how, person.roles))
          : reply.status(r.status === "created" ? 201 : 200).send(await joined(req, req.params.id, r, how));
      },
    );
    app.patch(
      "/v1/orgs/:id/members/:userId",
      {
        ...route,
        schema: op(
          {
            summary: "Change a person's roles, or turn their access off and on",
            description:
              "`roles` replaces the person's roles in your application (`[]` takes them all, the access stays; ignored for an `INTEGRATED` application). `active: false` stops them in your application only. `409`: an access group of the company gives a role that `roles` leaves out.",
            effects:
              "Turning off revokes the person's refresh tokens of your application in this org. New roles apply at the next refresh.",
            audit: "app_access.set, app_access.suspend, app_access.unsuspend",
            errors: [404, 409, 422],
          },
          { params: memberParams, body: updateMemberBody, response: { 200: memberView } },
        ),
      },
      async (req) => {
        const client = appOf(req);
        const { id: orgId, userId } = req.params;
        const r = await prov.updateMember(client, orgId, userId, req.body);
        const target = { orgId, targetType: "org_member", targetId: r.memberId };
        const base = { app: client.slug, member: r.member.email };
        if (req.body.active === false) await oidc.revoke({ userId, orgId, applicationId: client.id });
        if (r.added.length || r.removed.length)
          await record(req, { action: "app_access.set", ...target, metadata: { ...base, rolesAdded: r.added, rolesRemoved: r.removed } });
        if (req.body.active !== undefined)
          await record(req, { action: req.body.active ? "app_access.unsuspend" : "app_access.suspend", ...target, metadata: base });
        return r.member;
      },
    );
    app.delete(
      "/v1/orgs/:id/members/:userId",
      {
        ...route,
        schema: op(
          {
            summary: "Remove a person from your application",
            description:
              "Ends their access to your application in this organization. They also leave the organization if your application added them and no other application is in use. The account always stays. `409`: an access group of the company gives the access; use `active: false`.",
            effects: "Revokes the person's refresh tokens of your application in this org.",
            audit: "app_access.remove, org.member.remove",
            errors: [404, 409, 422],
          },
          { params: memberParams, response: { 204: z.null().describe("no content") } },
        ),
      },
      async (req, reply) => {
        const client = appOf(req);
        const { id: orgId, userId } = req.params;
        const r = await prov.removeMember(client, orgId, userId);
        await oidc.revoke({ userId, orgId, applicationId: client.id });
        const target = { orgId, targetType: "org_member", targetId: r.memberId };
        await record(req, { action: "app_access.remove", ...target, metadata: { app: client.slug, member: r.email } });
        if (r.leftOrg) await record(req, { action: "org.member.remove", ...target, metadata: { member: r.email } });
        return reply.status(204).send(null);
      },
    );
    app.post(
      "/v1/orgs/:id/members/:userId/link",
      {
        ...route,
        schema: op(
          {
            summary: "Make another activation link",
            description:
              'Only for an account your application created, that nobody activated and that no one else put in another organization (`409` otherwise). It never resets a password: the person uses "Esqueci minha senha".',
            audit: "user.password_link",
            errors: [404, 409, 422],
          },
          { params: memberParams, body: linkBody, response: { 200: linkOut } },
        ),
      },
      async (req) => {
        const { id: orgId, userId } = req.params;
        const { email } = await prov.assertMayActivate(appOf(req), orgId, userId);
        return activation(req, userId, email, req.body.delivery, orgId);
      },
    );
    app.post(
      "/v1/orgs/:id/invitations/:invitationId/link",
      {
        ...route,
        schema: op(
          {
            summary: "Send or copy an invitation again",
            description: "An invitation your application made, not accepted or canceled. Valid for 1 hour from now.",
            audit: "invitation.link",
            errors: [404, 409, 422],
          },
          { params: inviteParams, body: linkBody, response: { 200: linkOut } },
        ),
      },
      async (req) => {
        const client = appOf(req);
        await prov.getOrg(client, req.params.id); // still managed
        const i = await invitations.newLinkForApp(client.id, req.params.id, req.params.invitationId);
        const s = await deliverInvite(
          { inv: invitations, ...d, log: app.log },
          req.body.delivery,
          i.inv.email,
          i.orgName,
          i.link,
          await d.brandOf(client.clientId),
        );
        await record(req, {
          action: "invitation.link",
          orgId: i.inv.orgId,
          targetType: "invitation",
          targetId: i.inv.id,
          metadata: { email: i.inv.email, delivery: s.emailed ? "email" : "link" },
        });
        return { emailed: s.emailed, link: s.link };
      },
    );
    app.delete(
      "/v1/orgs/:id/invitations/:invitationId",
      {
        ...route,
        schema: op(
          {
            summary: "Cancel an invitation",
            description: "An invitation your application made. Its links stop working.",
            audit: "invitation.cancel",
            errors: [404, 409, 422],
          },
          { params: inviteParams, response: { 204: z.null().describe("no content") } },
        ),
      },
      async (req, reply) => {
        const client = appOf(req);
        await prov.getOrg(client, req.params.id);
        const i = await invitations.cancelForApp(client.id, req.params.id, req.params.invitationId);
        await record(req, {
          action: "invitation.cancel",
          orgId: i.orgId,
          targetType: "invitation",
          targetId: i.id,
          metadata: { email: i.email },
        });
        return reply.status(204).send(null);
      },
    );
  };
