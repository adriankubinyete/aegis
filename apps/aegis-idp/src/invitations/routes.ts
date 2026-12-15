import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import { z } from "zod";
import type { AuditService } from "../audit";
import { actorOf } from "../common/auth";
import type { Guards } from "../common/guards";
import { deliver, type Mailer } from "../common/mailer";
import { op } from "../common/openapi";
import { pageOf, pageQuery } from "../common/paging";
import { idParam, uuid } from "../common/schemas";
import type { Env } from "../env";
import type { InvitationsService } from "./contract";
import {
  acceptBody,
  acceptResponse,
  createdInvitation,
  createInvitationBody,
  invitationDto,
  invitationParams,
  inviteState,
  newLinkBody,
  previewBody,
  previewResponse,
} from "./schemas";

export const invitationsRoutes =
  (
    inv: InvitationsService,
    audit: AuditService,
    g: Guards,
    sessionUser: (cookie: string | undefined) => Promise<string | null>,
    env: Pick<Env, "RATE_LIMIT_MAX" | "ISSUER">,
    mailer: Mailer | null,
  ): FastifyPluginAsyncZod =>
  async (app) => {
    const limited = { rateLimit: { max: env.RATE_LIMIT_MAX, timeWindow: "1 minute" } };
    /** Emails the link, or gives it back to hand over (also when the send fails). */
    const send = async (how: "email" | "link", to: string, orgName: string, l: { id: string; token: string }) => {
      const link = `${env.ISSUER}/invite#${l.token}`;
      const emailed =
        how === "email" &&
        (await deliver(mailer, app.log, {
          to,
          subject: `Convite para ${orgName}`,
          text: `Você recebeu um convite para entrar em ${orgName}.\n\nAbra este link para aceitar (vale 7 dias e funciona uma vez):\n${link}\n\nSe você não esperava este convite, ignore este e-mail.`,
        }));
      if (!emailed) return { emailed, token: l.token, link };
      await inv.markEmailed(l.id);
      return { emailed, token: null, link: null };
    };
    const view = <T extends { invitedById: unknown; createdAt: unknown }>({ invitedById: _i, createdAt: _c, ...rest }: T) => rest;

    app.post(
      "/admin/orgs/:id/invitations",
      {
        preHandler: g.session,
        schema: op(
          {
            tag: "Members",
            summary: "Invite a member",
            description:
              "Creates an invitation and emails the link (`emailed`). With `delivery: link`, without SMTP, or when the send fails, deliver `link` yourself: it is shown once.",
            who: "Org OWNER, org ADMIN (MEMBER role, delegable app roles only), platform staff.",
            audit: "invitation.create",
            errors: [404, 422],
          },
          { params: idParam, body: createInvitationBody, response: { 201: createdInvitation } },
        ),
      },
      async (req, reply) => {
        const { inv: i, link, orgName } = await inv.create(actorOf(req).userId, req.params.id, req.body);
        const sent = await send(req.body.delivery, i.email, orgName, link);
        await audit.recordFrom(req, {
          action: "invitation.create",
          orgId: i.orgId,
          targetType: "invitation",
          targetId: i.id,
          metadata: { orgRole: i.orgRole, emailed: sent.emailed },
        });
        return reply.status(201).send({ ...view(i), ...sent });
      },
    );
    app.post(
      "/admin/orgs/:id/invitations/:invitationId/link",
      {
        preHandler: g.session,
        config: limited,
        schema: op(
          {
            tag: "Members",
            summary: "Send or copy an invitation again",
            description:
              "Makes one more link for an invitation that was not accepted or canceled, valid for 7 days from now (an expired invitation is open again). Earlier links work until they expire or one is used; at most 10.",
            who: "Whoever could create the same invitation now (its org role and app roles).",
            audit: "invitation.link",
            errors: [404, 409, 429],
          },
          { params: invitationParams, body: newLinkBody, response: { 200: createdInvitation } },
        ),
      },
      async (req) => {
        const { inv: i, link, orgName } = await inv.newLink(actorOf(req).userId, req.params.id, req.params.invitationId);
        const sent = await send(req.body.delivery, i.email, orgName, link);
        await audit.recordFrom(req, {
          action: "invitation.link",
          orgId: i.orgId,
          targetType: "invitation",
          targetId: i.id,
          metadata: { email: i.email, delivery: sent.emailed ? "email" : "link" },
        });
        return { ...view(i), ...sent };
      },
    );
    app.delete(
      "/admin/orgs/:id/invitations/:invitationId",
      {
        preHandler: g.session,
        schema: op(
          {
            tag: "Members",
            summary: "Cancel an invitation",
            description: "None of its links work any more. The invitation stays in the list as canceled.",
            who: "Whoever could create the same invitation now.",
            audit: "invitation.cancel",
            errors: [404, 409],
          },
          { params: invitationParams, response: { 204: z.null().describe("no content") } },
        ),
      },
      async (req, reply) => {
        const i = await inv.cancel(actorOf(req).userId, req.params.id, req.params.invitationId);
        await audit.recordFrom(req, {
          action: "invitation.cancel",
          orgId: i.orgId,
          targetType: "invitation",
          targetId: i.id,
          metadata: { email: i.email, orgRole: i.orgRole },
        });
        return reply.status(204).send(null);
      },
    );
    app.get(
      "/admin/invitations",
      {
        preHandler: g.canInOrg("members:invite"),
        schema: op(
          {
            tag: "Members",
            summary: "List every organization's invitations",
            description:
              "Every organization's invitations with the org's name, newest first, keyset paged (`limit`, `cursor`). `q` searches the email; `orgId` keeps one org; `state` is pending (not accepted, not expired), accepted or expired.",
            who: "Platform staff.",
            errors: [400],
          },
          {
            querystring: pageQuery.extend({
              orgId: uuid.optional(),
              state: inviteState.optional(),
            }),
            response: { 200: pageOf(invitationDto.extend({ orgName: z.string() })) },
          },
        ),
      },
      async (req) => {
        const p = await inv.listAll(req.query);
        return { ...p, items: p.items.map(view) };
      },
    );
    app.get(
      "/admin/orgs/:id/invitations",
      {
        preHandler: g.session,
        schema: op(
          {
            tag: "Members",
            summary: "List invitations",
            description:
              "Lists invitations of the organization, newest first, keyset paged (`limit`, `cursor`); `q` searches the email; `state` is pending, accepted, expired or canceled.",
            who: "Org OWNER/ADMIN or platform staff.",
            errors: [400, 404],
          },
          {
            params: idParam,
            querystring: pageQuery.extend({ state: inviteState.optional() }),
            response: { 200: pageOf(invitationDto) },
          },
        ),
      },
      async (req) => {
        const p = await inv.list(actorOf(req).userId, req.params.id, req.query);
        return { ...p, items: p.items.map(view) };
      },
    );

    // Public: the invitation token is the credential. Existing accounts must also hold a session for that email.
    app.post(
      "/invitations/accept",
      {
        schema: op(
          {
            tag: "Invitations",
            summary: "Accept an invitation",
            description: "Redeems the invitation token.",
            who: "Public; the token is the credential.",
            auth: "none",
            errors: [401, 410, 422, 429],
          },
          { body: acceptBody, response: { 200: acceptResponse } },
        ),
        config: limited,
      },
      async (req) => {
        const r = await inv.accept(req.body.token, req.body, await sessionUser(req.cookies["__Host-aegis_sid"]));
        await audit.record({
          action: "invitation.accept",
          actorId: r.userId,
          orgId: r.orgId,
          targetType: "invitation",
          targetId: r.inviteId,
          requestId: req.id,
        });
        return { orgId: r.orgId, userId: r.userId };
      },
    );

    // The page the emailed link opens. The token stays in the URL fragment (never reaches servers or proxy logs):
    // static/invite.js reads it and calls the two public endpoints.
    app.get("/invite", { schema: { hide: true } }, async (_req, reply) => reply.view("invite.eta", { csrf: await reply.generateCsrf() }));
    app.post(
      "/invitations/preview",
      {
        schema: op(
          {
            tag: "Invitations",
            summary: "Look at an invitation",
            description: "Organization, invited email and whether to create an account or sign in. Used by the invite page.",
            who: "Public; the token is the credential.",
            auth: "none",
            errors: [410, 422, 429],
          },
          { body: previewBody, response: { 200: previewResponse } },
        ),
        config: limited,
      },
      async (req) => inv.preview(req.body.token, await sessionUser(req.cookies["__Host-aegis_sid"])),
    );
  };
