import { expect, test } from "bun:test";
import { type HealthData, healthAlerts } from "./health";

const minute = (o: Partial<HealthData["minutes"][number]> = {}) => ({
  at: new Date(),
  requests: 10,
  errors5xx: 0,
  errors4xx: 0,
  p95Ms: 20,
  dbP95Ms: 2,
  loginFailures: 0,
  rateLimited: 0,
  authzDenied: 0,
  refreshReuse: 0,
  webhookFailures: 0,
  eventLoopLagMs: 5,
  rssMb: 100,
  poolWaiting: 0,
  ...o,
});
const healthy = (): HealthData =>
  ({
    instance: { startedAt: new Date(), rssMb: 100, redis: true, pool: { total: 2, idle: 2, waiting: 0 } },
    minutes: [minute(), minute()],
    routes: [{ method: "GET", route: "/x", count: 20, p95Ms: 20, errorRate: 0 }],
    logins: [{ hour: new Date(), ok: 3, failed: 0 }],
    webhooks: { pending: 0, oldestPendingAt: null, failed24h: 0, failing: [] },
    signingKeySince: new Date(),
  }) as unknown as HealthData;

test("all good: no alerts", () => {
  expect(healthAlerts(healthy(), { database: { ok: true, ms: 1 } })).toEqual([]);
});

test("failures come first, each says what and where", () => {
  const d = healthy();
  d.instance.redis = false;
  d.minutes.push(minute({ errors5xx: 2, p95Ms: 1500 }) as never);
  d.webhooks.failing = [{ applicationId: "a1", name: "Painel", failed: 3, lastError: "timeout" }];
  const a = healthAlerts(d, { database: { ok: false, ms: 1, error: "down" } });
  expect(a.map((x) => x.level)).toEqual(["error", "error", "warn", "warn", "warn"]);
  expect(a[0]!.title).toContain("database");
  expect(a.find((x) => x.title.includes("Painel"))?.to?.href).toContain("apps/a1");
  expect(a.some((x) => x.title.startsWith("Lento"))).toBe(true);
});
