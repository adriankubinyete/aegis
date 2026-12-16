import type { FastifyRequest } from "fastify";
import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import { z } from "zod";
import type { AuditService } from "../audit";
import type { Guards } from "../common/guards";
import { op } from "../common/openapi";
import { idParam, uuid } from "../common/schemas";
import type { WebhooksService } from "./contract";

/** absolute http(s), no user or password inside it, no fragment */
const url = z
  .string()
  .max(2000)
  .refine((v) => {
    try {
      const u = new URL(v);
      return (u.protocol === "https:" || u.protocol === "http:") && !u.username && !u.password && !u.hash;
    } catch {
      return false;
    }
  }, "must be an absolute http or https URL without credentials");
const status = z.object({
  url: z.string().nullable().describe("null: no webhook"),
  pending: z.number().int(),
  failed: z.number().int().describe("given up after about two days of tries"),
  recent: z
    .array(
      z.object({
        id: uuid,
        type: z.string(),
        state: z.enum(["sent", "waiting", "failed"]),
        attempts: z.number().int(),
        last_status: z.number().int().nullable().describe("HTTP status of the last answer; its body is never kept"),
        last_error: z.string().nullable(),
        at: z.date(),
      }),
    )
    .describe("the newest 10"),
});
const secret = z.string().describe("signs the calls (Standard Webhooks, HMAC-SHA256); shown once");

export const webhooksRoutes =
  (hooks: WebhooksService, audit: AuditService, g: Guards): FastifyPluginAsyncZod =>
  async (app) => {
    const tag = "Applications";
    const write = { preHandler: g.can("catalog:manage") };
    const who = "catalog:manage at platform scope.";
    const params = idParam;
    const record = (req: FastifyRequest, action: string, id: string, metadata = {}) =>
      audit.recordFrom(req, { action, targetType: "application", targetId: id, metadata });

    app.get(
      "/admin/apps/:id/webhook",
      {
        preHandler: g.can("catalog:read"),
        schema: op(
          {
            tag,
            summary: "The application's webhook",
            description: "Its address, how many events wait or failed, and the newest ones.",
            who: "catalog:read at platform scope.",
            errors: [404],
          },
          { params, response: { 200: status } },
        ),
      },
      (req) => hooks.status(req.params.id),
    );
    app.put(
      "/admin/apps/:id/webhook",
      {
        ...write,
        schema: op(
          {
            tag,
            summary: "Set the webhook address",
            description:
              "Aegis calls it when access to the application changes. The first time the answer carries the signing `secret`, once. In production: https, and not an address of this machine or link-local.",
            who,
            audit: "application.webhook_set",
            errors: [404, 409, 422],
          },
          { params, body: z.object({ url }), response: { 200: z.object({ url: z.string(), secret: secret.nullable() }) } },
        ),
      },
      async (req) => {
        const r = await hooks.setUrl(req.params.id, req.body.url);
        await record(req, "application.webhook_set", req.params.id, { host: new URL(r.url).host });
        return r;
      },
    );
    app.delete(
      "/admin/apps/:id/webhook",
      {
        ...write,
        schema: op(
          {
            tag,
            summary: "Remove the webhook",
            description: "Events that still wait are dropped.",
            who,
            audit: "application.webhook_remove",
            errors: [404],
          },
          { params, response: { 204: z.null().describe("no content") } },
        ),
      },
      async (req, reply) => {
        await hooks.remove(req.params.id);
        await record(req, "application.webhook_remove", req.params.id);
        return reply.status(204).send(null);
      },
    );
    app.post(
      "/admin/apps/:id/webhook/secret",
      {
        ...write,
        schema: op(
          {
            tag,
            summary: "Make a new signing secret",
            description: "Both secrets sign for 24 hours, so the application can change without losing events.",
            who,
            audit: "application.webhook_secret",
            errors: [404],
          },
          { params, response: { 200: z.object({ secret }) } },
        ),
      },
      async (req) => {
        const s = await hooks.rotateSecret(req.params.id);
        await record(req, "application.webhook_secret", req.params.id);
        return { secret: s };
      },
    );
    app.post(
      "/admin/apps/:id/webhook/test",
      {
        ...write,
        config: { rateLimit: { max: 30, timeWindow: "1 minute" } },
        schema: op(
          { tag, summary: "Send a test call", description: "Sends a `ping` now and tells what came back.", who, errors: [404, 429] },
          {
            params,
            response: { 200: z.object({ ok: z.boolean(), status: z.number().int().nullable(), error: z.string().nullable() }) },
          },
        ),
      },
      (req) => hooks.test(req.params.id),
    );
    app.post(
      "/admin/apps/:id/webhook/retry",
      {
        ...write,
        schema: op(
          { tag, summary: "Send the failed events again", description: "Each goes out with the state of now.", who, errors: [404] },
          { params, response: { 200: z.object({ queued: z.number().int() }) } },
        ),
      },
      async (req) => ({ queued: await hooks.retryFailed(req.params.id) }),
    );
  };
