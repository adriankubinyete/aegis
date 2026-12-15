import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import { z } from "zod";
import type { AuditService } from "../audit";
import { actorOf } from "../common/auth";
import type { Guards } from "../common/guards";
import type { Mailer } from "../common/mailer";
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
    /** Never throws: a failed send leaves the link for the admin to deliver. The link is never logged. */
    const email = async (to: string, orgName: string, link: string) => {
      if (!mailer) return false;
      try {
        await mailer.send({
          to,
          subject: `Invitation to ${orgName}`,
          text: `You were invited to join ${orgName}.\n\nOpen this link to accept (valid for 7 days, works once):\n${link}\n\nIf you did not expect this invitation, ignore this email.`,
        });
        return true;
      } catch (e) {
        app.log.warn({ ns: "mail", err: (e as Error).message }, "invitation email failed");
        return false;
      }
    };
    const view = <T extends { tokenHash: unknown; invitedById: unknown; createdAt: unknown }>({
      tokenHash: _t,
      invitedById: _i,
      createdAt: _c,
      ...rest
    }: T) => rest;

    app.post(
      "/admin/orgs/:id/invitations",
      {
        preHandler: g.session,
        schema: op(
          {
            tag: "Members",
            summary: "Invite a member",
            description:
              "Creates an invitation and emails the link when SMTP is set up (`emailed`). Otherwise deliver `link` yourself: it is shown once.",
            who: "Org OWNER, org ADMIN (MEMBER role, delegable app roles only), platform staff.",
            audit: "invitation.create",
            errors: [404, 422],
          },
          { params: idParam, body: createInvitationBody, response: { 201: createdInvitation } },
        ),
      },
      async (req, reply) => {
        const { inv: i, token, orgName } = await inv.create(actorOf(req).userId, req.params.id, req.body);
        const link = `${env.ISSUER}/invite#${token}`;
        const emailed = await email(i.email, orgName, link);
        await audit.recordFrom(req, {
          action: "invitation.create",
          orgId: i.orgId,
          targetType: "invitation",
          targetId: i.id,
          metadata: { orgRole: i.orgRole, emailed },
        });
        return reply.status(201).send({ ...view(i), token, link, emailed });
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
              state: z.enum(["pending", "accepted", "expired"]).optional(),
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
              "Lists invitations of the organization, newest first, keyset paged (`limit`, `cursor`); `q` searches the email; `state` is pending, accepted or expired.",
            who: "Org OWNER/ADMIN or platform staff.",
            errors: [400, 404],
          },
          {
            params: idParam,
            querystring: pageQuery.extend({ state: z.enum(["pending", "accepted", "expired"]).optional() }),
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
