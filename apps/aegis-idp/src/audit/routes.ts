import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import { z } from "zod";
import type { Guards } from "../common/guards";
import { op } from "../common/openapi";
import type { AuditService } from "./contract";
import { auditDto, auditQuery } from "./schemas";

export const auditRoutes =
  (audit: AuditService, g: Guards): FastifyPluginAsyncZod =>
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
              "Business events recorded in the database (not application logs), newest first. Optionally filter by `orgId`. Metadata never contains secrets or tokens.",
            who: "Platform OWNER or ADMIN only.",
          },
          { querystring: auditQuery, response: { 200: z.array(auditDto) } },
        ),
      },
      (req) => audit.list(req.query),
    );
  };
