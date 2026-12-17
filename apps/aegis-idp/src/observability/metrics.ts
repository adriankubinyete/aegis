import type { Pool } from "pg";
import { Counter, collectDefaultMetrics, Gauge, Histogram, Registry } from "prom-client";

/** All metric labels are bounded sets: never user ids, org ids or raw paths. */
export function createMetrics() {
  const registry = new Registry();
  collectDefaultMetrics({ register: registry });
  const c = (name: string, help: string, labelNames: string[]) => new Counter({ name, help, labelNames, registers: [registry] });
  return {
    registry,
    httpDuration: new Histogram({
      name: "http_request_duration_seconds",
      help: "HTTP request duration",
      labelNames: ["method", "route", "status_class"],
      registers: [registry],
      buckets: [0.005, 0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1, 2.5, 5],
    }),
    httpTotal: c("http_requests_total", "HTTP requests", ["method", "route", "status_class", "status"]),
    logins: c("aegis_logins_total", "Login attempts", ["method", "result"]),
    tokensIssued: c("aegis_tokens_issued_total", "Tokens issued", ["grant_type"]),
    refreshReuse: c("aegis_refresh_token_reuse_total", "Refresh token reuse detections", []),
    rateLimitHits: c("aegis_rate_limit_hits_total", "Rate limit rejections", ["route"]),
    passkeyCeremonies: c("aegis_passkey_ceremonies_total", "Passkey ceremonies", ["ceremony", "result"]),
    totpChecks: c("aegis_totp_checks_total", "Authenticator app code checks", ["kind", "result"]),
    recoveryCodes: c("aegis_recovery_codes_used_total", "Recovery code attempts", ["result"]),
    webhooks: c("aegis_webhook_calls_total", "Webhook calls", ["result"]),
    authzDenied: c("aegis_authz_denied_total", "Denied authorizations", ["rule"]),
    dbDuration: new Histogram({
      name: "aegis_db_query_duration_seconds",
      help: "Prisma query duration",
      labelNames: ["model", "operation"],
      registers: [registry],
      buckets: [0.001, 0.0025, 0.005, 0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1],
    }),
    readiness: new Gauge({
      name: "aegis_readiness",
      help: "1 if the readiness check passed on the last /readyz probe",
      labelNames: ["check"],
      registers: [registry],
    }),
    watchPool(pool: Pool) {
      new Gauge({
        name: "aegis_db_pool_connections",
        help: "pg pool connections by state",
        labelNames: ["state"],
        registers: [registry],
        collect() {
          this.set({ state: "total" }, pool.totalCount);
          this.set({ state: "idle" }, pool.idleCount);
          this.set({ state: "waiting" }, pool.waitingCount);
        },
      });
    },
  };
}
export type Metrics = ReturnType<typeof createMetrics>;
