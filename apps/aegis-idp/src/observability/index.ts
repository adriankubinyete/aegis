import { timingSafeEqual } from "node:crypto";
import { readdirSync } from "node:fs";
import type { FastifyPluginAsync } from "fastify";
import fp from "fastify-plugin";
import { notFound, unauthorized } from "../common/errors";
import { PRIVATE_IP } from "../common/origin";
import { VERSION } from "../common/version";
import type { Metrics } from "./metrics";

export { createHistory, type History } from "./history";
export { readLogs, STATUS_CLASS } from "./log-reader";
export { createMetrics, type Metrics } from "./metrics";

export type Check = { name: string; run: () => Promise<unknown> };
export type ObservabilityDeps = { metrics: Metrics; metricsToken?: string; checks: Check[] };

const same = (a: string, b: string) => a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));
const statusClass = (s: number) => `${Math.floor(s / 100)}xx`;

export const MIGRATIONS_DIR = new URL("../../prisma/migrations/", import.meta.url);
export const countMigrationsOnDisk = () => readdirSync(MIGRATIONS_DIR, { withFileTypes: true }).filter((d) => d.isDirectory()).length;

export type CheckResult = { ok: boolean; ms: number; error?: string };
/** Runs every readiness check in parallel. The error text is for staff and logs only: it can name hosts and users. */
export async function runChecks(checks: Check[]) {
  const out: Record<string, CheckResult> = {};
  await Promise.all(
    checks.map(async (c) => {
      const t = performance.now();
      try {
        await c.run();
        out[c.name] = { ok: true, ms: Math.round(performance.now() - t) };
      } catch (e) {
        out[c.name] = { ok: false, ms: Math.round(performance.now() - t), error: e instanceof Error ? e.message : "failed" };
      }
    }),
  );
  return { ok: Object.values(out).every((c) => c.ok), checks: out };
}

/** The checks for /readyz: ok and latency only; a failure is logged with its error and set in the metrics. */
async function publicReadiness(deps: ObservabilityDeps, log: { warn: (o: object, m: string) => void }) {
  const { ok, checks } = await runChecks(deps.checks);
  const pub: Record<string, { ok: boolean; ms: number }> = {};
  for (const [name, c] of Object.entries(checks)) {
    deps.metrics.readiness.set({ check: name }, c.ok ? 1 : 0);
    if (!c.ok) log.warn({ ns: "readyz", check: name, err: c.error }, "readiness check failed");
    pub[name] = { ok: c.ok, ms: c.ms };
  }
  return { ok, checks: pub };
}

/** Page assets and probes: one line each would bury the rest. Their failures still show. */
const QUIET = /^\/(static\/|console(\/|$)|favicon\.ico$|\.well-known\/appspecific\/|healthz$|readyz$|metrics$|admin\/logs$)/;
/** Part of normal use: no session yet, a second factor to confirm, a scanner trying random paths. */
const EXPECTED = new Set(["unauthorized", "mfa_required", "login_required", "interaction_required", "route_not_found"]);
/** The level of the access line: 5xx error, a refused request warn, the rest info (debug for assets and probes). */
export function accessLevel(route: string, status: number, error?: string): "debug" | "info" | "warn" | "error" {
  if (status >= 500) return "error";
  if (error ? !EXPECTED.has(error) : status >= 400) return "warn";
  return status < 400 && QUIET.test(route) ? "debug" : "info";
}

/** One access-log line + HTTP metrics per request, /metrics, /healthz, /readyz. */
export const observabilityPlugin = (deps: ObservabilityDeps): FastifyPluginAsync =>
  fp(async (app) => {
    const { metrics } = deps;
    app.decorateRequest("actor", null);
    app.decorateRequest("logOrgId", undefined);
    app.decorateRequest("logActorId", undefined);
    app.decorateRequest("logError", undefined);

    app.addHook("onRequest", async (req, reply) => {
      reply.header("x-request-id", req.id);
    });
    app.addHook("onResponse", async (req, reply) => {
      const route = req.routeOptions?.url ?? "unmatched"; // template, never the raw URL
      const sc = statusClass(reply.statusCode);
      const secs = reply.elapsedTime / 1000;
      if (route !== "/metrics" && route !== "/healthz") {
        metrics.httpDuration.observe({ method: req.method, route, status_class: sc }, secs);
        metrics.httpTotal.inc({ method: req.method, route, status_class: sc, status: String(reply.statusCode) });
      }
      req.log[accessLevel(route, reply.statusCode, req.logError?.error)](
        {
          ns: "http",
          method: req.method,
          route,
          status: reply.statusCode,
          durationMs: Math.round(reply.elapsedTime * 100) / 100,
          actorId: req.logActorId ?? req.actor?.userId,
          orgId: req.logOrgId ?? (route.startsWith("/admin/orgs/:id") ? (req.params as { id?: string }).id : undefined),
          ...req.logError,
        },
        "request",
      );
    });

    app.get("/healthz", { schema: { hide: true } }, async () => ({ status: "ok", version: VERSION }));

    // public (load balancers): ok and latency per check only; the error text goes to the log and to /admin/health
    app.get("/readyz", { schema: { hide: true } }, async (req, reply) => {
      const { ok, checks } = await publicReadiness(deps, req.log);
      return reply.status(ok ? 200 : 503).send({ status: ok ? "ready" : "not_ready", checks });
    });

    app.get("/metrics", { schema: { hide: true } }, async (req, reply) => {
      if (deps.metricsToken) {
        const m = /^Bearer (.+)$/.exec(req.headers.authorization ?? "");
        if (!m?.[1] || !same(m[1], deps.metricsToken)) throw unauthorized();
      } else if (!PRIVATE_IP.test(req.ip)) throw notFound("Route");
      return reply.header("content-type", metrics.registry.contentType).send(await metrics.registry.metrics());
    });
  });
