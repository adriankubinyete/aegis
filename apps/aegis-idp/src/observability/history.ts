// The last hour of this instance, one point a minute, for the console's health page: what the counters of /metrics did
// in each minute (requests, errors, p95), plus a few gauges.
// ponytail: in memory, per instance, gone on restart. A real history (days, every replica) is Prometheus scraping /metrics.
import type { Metrics } from "./metrics";

type Sample = { labels: Record<string, string | number>; value: number; metricName?: string };
const valuesOf = async (m: Metrics, name: string): Promise<Sample[]> =>
  ((await m.registry.getSingleMetric(name)?.get())?.values as Sample[] | undefined) ?? [];

/**
 * A quantile from a histogram's cumulative buckets (`le` → count), interpolated inside the bucket as Prometheus'
 * histogram_quantile does. Null when there is nothing; the last finite bound when it falls in +Inf.
 */
export function quantile(q: number, buckets: [le: number, count: number][]): number | null {
  const bs = [...buckets].sort((a, b) => a[0] - b[0]);
  const total = bs.at(-1)?.[1] ?? 0;
  if (total <= 0) return null;
  const rank = q * total;
  let prevLe = 0;
  let prevCount = 0;
  for (const [le, count] of bs) {
    if (count >= rank) {
      if (!Number.isFinite(le)) return prevLe;
      return count === prevCount ? le : prevLe + ((le - prevLe) * (rank - prevCount)) / (count - prevCount);
    }
    prevLe = le;
    prevCount = count;
  }
  return prevLe;
}

/** Histogram samples → cumulative buckets per series key (the labels but `le`). */
function bucketsBy(samples: Sample[], key: (l: Sample["labels"]) => string) {
  const out = new Map<string, Map<number, number>>();
  for (const s of samples) {
    if (!s.metricName?.endsWith("_bucket")) continue;
    const k = key(s.labels);
    const le = s.labels.le === "+Inf" ? Number.POSITIVE_INFINITY : Number(s.labels.le);
    const m = out.get(k) ?? new Map<number, number>();
    m.set(le, (m.get(le) ?? 0) + s.value);
    out.set(k, m);
  }
  return out;
}
const sum = (xs: Sample[], keep: (l: Sample["labels"]) => boolean = () => true) =>
  xs.reduce((n, s) => (keep(s.labels) ? n + s.value : n), 0);
const ms = (s: number | null) => (s === null ? null : Math.round(s * 1000));

export type Point = {
  at: Date;
  requests: number;
  errors5xx: number;
  errors4xx: number;
  /** of the requests in that minute */
  p95Ms: number | null;
  dbP95Ms: number | null;
  loginFailures: number;
  rateLimited: number;
  authzDenied: number;
  refreshReuse: number;
  webhookFailures: number;
  eventLoopLagMs: number | null;
  rssMb: number;
  poolWaiting: number;
};
export type RouteStat = {
  method: string;
  route: string;
  count: number;
  p50Ms: number | null;
  p95Ms: number | null;
  p99Ms: number | null;
  errors4xx: number;
  errors5xx: number;
  errorRate: number;
};

/** The counters as they are now (cumulative since the process started). */
async function snapshot(m: Metrics) {
  const [http, total, db, logins, rate, denied, reuse, hooks, lag, pool] = await Promise.all(
    [
      "http_request_duration_seconds",
      "http_requests_total",
      "aegis_db_query_duration_seconds",
      "aegis_logins_total",
      "aegis_rate_limit_hits_total",
      "aegis_authz_denied_total",
      "aegis_refresh_token_reuse_total",
      "aegis_webhook_calls_total",
      "nodejs_eventloop_lag_p99_seconds",
      "aegis_db_pool_connections",
    ].map((n) => valuesOf(m, n)),
  );
  const all = () => "all";
  return {
    http: bucketsBy(http!, all).get("all") ?? new Map<number, number>(),
    db: bucketsBy(db!, all).get("all") ?? new Map<number, number>(),
    requests: sum(total!),
    errors5xx: sum(total!, (l) => l.status_class === "5xx"),
    errors4xx: sum(total!, (l) => l.status_class === "4xx"),
    loginFailures: sum(logins!, (l) => l.result !== "success"),
    rateLimited: sum(rate!),
    authzDenied: sum(denied!),
    refreshReuse: sum(reuse!),
    webhookFailures: sum(hooks!, (l) => l.result === "failed"),
    lag: lag![0]?.value ?? null,
    poolWaiting: sum(pool!, (l) => l.state === "waiting"),
  };
}
type Snap = Awaited<ReturnType<typeof snapshot>>;
const diff = (a: Map<number, number>, b: Map<number, number>): [number, number][] => [...a].map(([le, n]) => [le, n - (b.get(le) ?? 0)]);

export function createHistory(metrics: Metrics, { everyMs = 60_000, keep = 60 } = {}) {
  const points: Point[] = [];
  let last: Snap | null = null;
  const tick = async () => {
    const now = await snapshot(metrics);
    if (last) {
      const d = (k: keyof Snap) => (now[k] as number) - (last![k] as number);
      points.push({
        at: new Date(),
        requests: d("requests"),
        errors5xx: d("errors5xx"),
        errors4xx: d("errors4xx"),
        p95Ms: ms(quantile(0.95, diff(now.http, last.http))),
        dbP95Ms: ms(quantile(0.95, diff(now.db, last.db))),
        loginFailures: d("loginFailures"),
        rateLimited: d("rateLimited"),
        authzDenied: d("authzDenied"),
        refreshReuse: d("refreshReuse"),
        webhookFailures: d("webhookFailures"),
        eventLoopLagMs: ms(now.lag),
        rssMb: Math.round(process.memoryUsage().rss / 2 ** 20),
        poolWaiting: now.poolWaiting,
      });
      if (points.length > keep) points.shift();
    }
    last = now;
  };
  void tick();
  const timer = setInterval(() => void tick().catch(() => {}), everyMs);
  timer.unref?.(); // never keeps the process (or a test run) alive
  return {
    points: () => [...points],
    /** every route since the process started, by p95 */
    async routes(): Promise<RouteStat[]> {
      const [http, total] = await Promise.all([
        valuesOf(metrics, "http_request_duration_seconds"),
        valuesOf(metrics, "http_requests_total"),
      ]);
      const key = (l: Sample["labels"]) => `${l.method} ${l.route}`;
      const add = (m: Map<string, number>, k: string, v: number) => m.set(k, (m.get(k) ?? 0) + v);
      const counts = new Map<string, number>();
      const e4 = new Map<string, number>();
      const e5 = new Map<string, number>();
      for (const s of total) {
        const k = key(s.labels);
        add(counts, k, s.value);
        if (s.labels.status_class === "4xx") add(e4, k, s.value);
        if (s.labels.status_class === "5xx") add(e5, k, s.value);
      }
      return [...bucketsBy(http, key)].map(([k, b]) => {
        const [method = "", route = ""] = k.split(" ");
        const count = counts.get(k) ?? 0;
        const errors5xx = e5.get(k) ?? 0;
        const q = (x: number) => ms(quantile(x, [...b]));
        return {
          method,
          route,
          count,
          p50Ms: q(0.5),
          p95Ms: q(0.95),
          p99Ms: q(0.99),
          errors4xx: e4.get(k) ?? 0,
          errors5xx,
          errorRate: count ? errors5xx / count : 0,
        };
      });
    },
    stop: () => clearInterval(timer),
  };
}
export type History = ReturnType<typeof createHistory>;
