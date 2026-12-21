import { expect, test } from "bun:test";
import { createMetrics } from "../src/observability";
import { createHistory, quantile } from "../src/observability/history";

test("p95 from cumulative buckets, as Prometheus interpolates it", () => {
  expect(quantile(0.95, [])).toBeNull();
  expect(
    quantile(0.95, [
      [0.1, 0],
      [Number.POSITIVE_INFINITY, 0],
    ]),
  ).toBeNull();
  // 100 requests: 50 under 10 ms, 100 under 100 ms → rank 95 sits 45/50 into (0.01, 0.1]
  expect(
    quantile(0.95, [
      [0.01, 50],
      [0.1, 100],
      [Number.POSITIVE_INFINITY, 100],
    ]),
  ).toBeCloseTo(0.091, 5);
  // all in +Inf: the last finite bound
  expect(
    quantile(0.95, [
      [1, 0],
      [Number.POSITIVE_INFINITY, 10],
    ]),
  ).toBe(1);
});

test("a point is the difference between two minutes, and routes keep their p95 and errors", async () => {
  const m = createMetrics();
  const h = createHistory(m, { everyMs: 20 });
  await Bun.sleep(5);
  for (let i = 0; i < 10; i++) {
    m.httpDuration.observe({ method: "GET", route: "/x", status_class: i ? "2xx" : "5xx" }, 0.05);
    m.httpTotal.inc({ method: "GET", route: "/x", status_class: i ? "2xx" : "5xx", status: i ? "200" : "500" });
  }
  m.webhooks.inc({ result: "failed" });
  m.webhooks.inc({ result: "sent" });
  await Bun.sleep(40);
  h.stop();
  const p = h.points();
  expect(p.reduce((n, x) => n + x.requests, 0)).toBe(10);
  expect(p.reduce((n, x) => n + x.errors5xx, 0)).toBe(1);
  expect(p.reduce((n, x) => n + x.webhookFailures, 0)).toBe(1);
  const [r] = await h.routes();
  expect(r).toMatchObject({ method: "GET", route: "/x", count: 10, errorRate: 0.1 });
  expect(r!.p95Ms).toBeGreaterThan(25);
  expect(r!.p95Ms).toBeLessThanOrEqual(50);
});
