import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import type { z } from "zod";
import type { ApplicationsService } from "../applications";
import type { Guards } from "../common/guards";
import { op } from "../common/openapi";
import { idParam } from "../common/schemas";
import type { UsersService } from "../users";
import type { AuditService } from "./contract";
import { auditPage, auditQuery } from "./schemas";

type AuditQuery = z.infer<typeof auditQuery>;

export const auditRoutes =
  (audit: AuditService, users: UsersService, apps: ApplicationsService, g: Guards): FastifyPluginAsyncZod =>
  async (app) => {
    /** the page of events, with the actor's email and picture date; `actor` (an email) becomes an id, an unknown one matches nothing */
    const page = async (q: AuditQuery, applicationId?: string) => {
      const { actor, ...rest } = q;
      let actorId: string | undefined;
      if (actor) {
        const u = await users.byEmail(actor);
        if (!u) return { items: [], nextCursor: null, total: 0 };
        actorId = u.id;
      }
      const p = await audit.list({ ...rest, actorId, applicationId });
      const actors = await users.actorsOf(p.items.flatMap((e) => (e.actorId ? [e.actorId] : [])));
      return {
        ...p,
        items: p.items.map((e) => {
          const a = e.actorId ? actors[e.actorId] : undefined;
          return { ...e, actorEmail: a?.email ?? null, actorAvatarUpdatedAt: a?.avatarUpdatedAt ?? null };
        }),
      };
    };

    app.get(
      "/admin/audit",
      {
        preHandler: g.canInOrg("audit:read"),
        schema: op(
          {
            tag: "Audit",
            summary: "List audit events",
            description:
              "Business events recorded in the database (not application logs), newest first. Filters: `orgId`, `actor` (email), `action` (prefix), `from`/`to` (ISO dates). Pages: pass `nextCursor` back as `cursor`, or ask for one by number with `offset`. Metadata never contains secrets or tokens.",
            who: "audit:read in Aegis; with `orgId`, audit:read in that org (its own events only).",
            errors: [400, 403],
          },
          { querystring: auditQuery, response: { 200: auditPage } },
        ),
      },
      async (req) => page(req.query),
    );

    app.get(
      "/admin/apps/:id/audit",
      {
        preHandler: g.can("audit:read"),
        schema: op(
          {
            tag: "Audit",
            summary: "List one application's audit events",
            description:
              "The events about this application only (the app itself, its roles and permissions, members' access to it, sign-ins to it), newest first. The application is fixed by the server: the filters (`orgId`, `actor`, `action`, `from`/`to`) narrow inside it and never widen it. Pages: pass `nextCursor` back as `cursor`, or ask for one by number with `offset`.",
            who: "audit:read in Aegis (later: whoever manages this application).",
            errors: [400, 404],
          },
          { params: idParam, querystring: auditQuery, response: { 200: auditPage } },
        ),
      },
      async (req) => {
        await apps.mustGet(req.params.id);
        return page(req.query, req.params.id);
      },
    );
  };
