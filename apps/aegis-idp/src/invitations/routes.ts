import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import { z } from "zod";
import type { AuditService } from "../audit";
import { actorOf } from "../common/auth";
import type { Guards } from "../common/guards";
import { op } from "../common/openapi";
import { idParam } from "../common/schemas";
import type { Env } from "../env";
import type { InvitationsService } from "./contract";
import { acceptBody, acceptResponse, createdInvitation, createInvitationBody, invitationDto } from "./schemas";

export const invitationsRoutes =
  (
    inv: InvitationsService,
    audit: AuditService,
    g: Guards,
    sessionUser: (cookie: string | undefined) => Promise<string | null>,
    env: Pick<Env, "RATE_LIMIT_MAX">,
  ): FastifyPluginAsyncZod =>
  async (app) => {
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
            description: "Creates an invitation.",
            who: "Org OWNER, org ADMIN (MEMBER role, delegable app roles only), platform staff.",
            audit: "invitation.create",
            errors: [404, 422],
          },
          { params: idParam, body: createInvitationBody, response: { 201: createdInvitation } },
        ),
      },
      async (req, reply) => {
        const { inv: i, token } = await inv.create(actorOf(req).userId, req.params.id, req.body);
        await audit.recordFrom(req, {
          action: "invitation.create",
          orgId: i.orgId,
          targetType: "invitation",
          targetId: i.id,
          metadata: { orgRole: i.orgRole },
        });
        return reply.status(201).send({ ...view(i), token });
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
            description: "Lists invitations of the organization.",
            who: "Org OWNER/ADMIN or platform staff.",
            errors: [404],
          },
          { params: idParam, response: { 200: z.array(invitationDto) } },
        ),
      },
      async (req) => (await inv.list(actorOf(req).userId, req.params.id)).map(view),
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
        config: { rateLimit: { max: env.RATE_LIMIT_MAX, timeWindow: "1 minute" } },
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
  };
