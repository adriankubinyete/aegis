import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import type { Guards } from "../common/guards";
import { op } from "../common/openapi";
import type { UsersService } from "../users";
import type { AuditService } from "./contract";
import { auditPage, auditQuery } from "./schemas";

export const auditRoutes =
  (audit: AuditService, users: UsersService, g: Guards): FastifyPluginAsyncZod =>
  async (app) => {
    app.get(
      "/admin/audit",
      {
        preHandler: g.staff,
        schema: op(
          {
            tag: "Audit",
            summary: "List audit events",
            description:
              "Business events recorded in the database (not application logs), newest first. Filters: `orgId`, `actor` (email), `action` (prefix), `from`/`to` (ISO dates). Pages: pass `nextCursor` back as `cursor`. Metadata never contains secrets or tokens.",
            who: "Platform OWNER or ADMIN only.",
            errors: [400],
          },
          { querystring: auditQuery, response: { 200: auditPage } },
        ),
      },
      async (req) => {
        const { actor, ...q } = req.query;
        let actorId: string | undefined;
        if (actor) {
          const u = await users.byEmail(actor);
          if (!u) return { items: [], nextCursor: null };
          actorId = u.id;
        }
        const page = await audit.list({ ...q, actorId });
        const emails = await users.emailsOf(page.items.flatMap((e) => (e.actorId ? [e.actorId] : [])));
        return { ...page, items: page.items.map((e) => ({ ...e, actorEmail: e.actorId ? (emails[e.actorId] ?? null) : null })) };
      },
    );
  };
