// The console's health page: the readiness checks, this instance's last hour, and the facts in the database that say
// whether something is failing (webhooks, sign-ins) or needs care (the signing key).
import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import { z } from "zod";
import type { AuditService } from "../audit";
import type { Guards } from "../common/guards";
import { op } from "../common/openapi";
import { uuid } from "../common/schemas";
import { type History, readLogs, STATUS_CLASS } from "../observability";

import type { OidcService } from "../oidc";
import type { WebhooksService } from "../webhooks";

export type HealthPageDeps = {
  history: History;
  webhooks: WebhooksService;
  audit: AuditService;
  oidc: OidcService;
  /** rate limiting and the cache need Redis; without it both are off */
  redis: boolean;
  pool: () => { total: number; idle: number; waiting: number };
  /** the log files' folder; null when LOG_FILE=false (the logs go to stdout only) */
  logDir: string | null;
};

const n = z.number();
const ms = z.number().nullable();
const point = z.object({
  at: z.date(),
  requests: n,
  errors5xx: n,
  errors4xx: n,
  p95Ms: ms,
  dbP95Ms: ms,
  loginFailures: n,
  rateLimited: n,
  authzDenied: n,
  refreshReuse: n,
  webhookFailures: n,
  eventLoopLagMs: ms,
  rssMb: n,
  poolWaiting: n,
});
const LOGIN = ["auth.login", "auth.login_failed"];

export const healthPageRoutes =
  (d: HealthPageDeps, g: Guards): FastifyPluginAsyncZod =>
  async (app) => {
    app.get(
      "/admin/health/metrics",
      {
        preHandler: g.can("health:read"),
        schema: op(
          {
            tag: "Observability",
            summary: "What the health page shows",
            description:
              "`instance` and `minutes` (one point a minute, the last hour) and `routes` (since the process started) are of the instance that answered: in memory, gone on restart; for days and every replica, scrape `/metrics`. `logins` (per hour, 24 h), `webhooks` and `signingKeySince` come from the database.",
            who: "health:read.",
          },
          {
            response: {
              200: z.object({
                instance: z.object({
                  startedAt: z.date(),
                  rssMb: n,
                  redis: z.boolean(),
                  pool: z.object({ total: n, idle: n, waiting: n }),
                }),
                minutes: z.array(point),
                routes: z.array(
                  z.object({
                    method: z.string(),
                    route: z.string(),
                    count: n,
                    p50Ms: ms,
                    p95Ms: ms,
                    p99Ms: ms,
                    errors4xx: n,
                    errors5xx: n,
                    errorRate: n.describe("5xx share, 0 to 1"),
                  }),
                ),
                logins: z.array(z.object({ hour: z.date(), ok: n, failed: n })),
                webhooks: z.object({
                  pending: n,
                  oldestPendingAt: z.date().nullable(),
                  failed24h: n,
                  failing: z.array(z.object({ applicationId: uuid, name: z.string(), failed: n, lastError: z.string().nullable() })),
                }),
                signingKeySince: z.date().nullable(),
              }),
            },
          },
        ),
      },
      async () => {
        const [routes, perHour, webhooks, signingKeySince] = await Promise.all([
          d.history.routes(),
          d.audit.perHour(LOGIN, 24),
          d.webhooks.overview(),
          d.oidc.activeKeySince(),
        ]);
        // every hour of the last 24, the empty ones too: a gap in a chart reads as "no data", not "no sign-ins"
        const hour = (t: number) => Math.floor(t / 3600_000) * 3600_000;
        const now = hour(Date.now());
        const logins = Array.from({ length: 24 }, (_, i) => {
          const h = now - (23 - i) * 3600_000;
          const at = (a: string) => perHour.find((r) => r.action === a && r.hour.getTime() === h)?.count ?? 0;
          return { hour: new Date(h), ok: at("auth.login"), failed: at("auth.login_failed") };
        });
        return {
          instance: {
            startedAt: new Date(Date.now() - process.uptime() * 1000),
            rssMb: Math.round(process.memoryUsage().rss / 2 ** 20),
            redis: d.redis,
            pool: d.pool(),
          },
          minutes: d.history.points(),
          routes: routes.filter((r) => r.count > 0).sort((a, b) => (b.p95Ms ?? 0) - (a.p95Ms ?? 0)), // all of them: as many as the API has routes
          logins,
          webhooks,
          signingKeySince,
        };
      },
    );

    app.get(
      "/admin/logs",
      {
        preHandler: g.can("logs:read"),
        schema: op(
          {
            tag: "Observability",
            summary: "The IdP's log lines",
            description:
              "The JSON lines in `LOG_DIR` (newest first) of the instance that answered, at or above `level`. `reqId` matches a prefix (the terminal shows 8 characters). `q` looks in the message, the route, the error and the start of the request id; `status` keeps the requests answered with that class. Each line carries the name of its file in `logFile`. Reads at most 5 MB per call: with few matches, follow `nextCursor`. `available` is false when `LOG_FILE=false` or the folder cannot be read.",
            who: "logs:read.",
          },
          {
            querystring: z.object({
              level: z.enum(["trace", "debug", "info", "warn", "error", "fatal"]).default("info"),
              reqId: z.string().trim().max(100).optional(),
              q: z.string().trim().max(100).optional(),
              status: z.enum(STATUS_CLASS).optional(),
              cursor: z.string().max(200).optional(),
              limit: z.coerce.number().int().min(1).max(200).default(100),
            }),
            response: {
              200: z.object({
                available: z.boolean(),
                items: z.array(z.record(z.string(), z.unknown())),
                nextCursor: z.string().nullable(),
              }),
            },
          },
        ),
      },
      async (req) => {
        if (!d.logDir) return { available: false, items: [], nextCursor: null };
        try {
          const page = await readLogs(d.logDir, { ...req.query, reqId: req.query.reqId || undefined });
          return { available: true, items: page.items, nextCursor: page.nextCursor };
        } catch (e) {
          req.log.warn({ ns: "logs", err: e }, "log folder unreadable");
          return { available: false, items: [], nextCursor: null };
        }
      },
    );
  };
