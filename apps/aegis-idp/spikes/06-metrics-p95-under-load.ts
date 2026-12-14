// Spike 6: prom-client histogram -> p95 under load. Computes p95 from the scraped buckets (what Prometheus' histogram_quantile does)
// and, if Prometheus is reachable, compares with its answer.
// Run: bun run spikes/06-metrics-p95-under-load.ts                       (self-contained: starts its own app, local p95 only)
//      TARGET=http://localhost:3000 METRICS_TOKEN=... bun run spikes/06-...   (loads a RUNNING IdP that Prometheus scrapes, then asks Prometheus)
import { setup } from "../test/helpers";

const target = process.env.TARGET;
const token = process.env.METRICS_TOKEN ?? "test-metrics-token-1234";
const c = target ? null : await setup();
if (c) await c.app.listen({ port: 0, host: "127.0.0.1" });
const base = target ?? `http://127.0.0.1:${(c!.app.server.address() as { port: number }).port}`;
const N = 3000,
  CONC = 50;
if (target) {
  await fetch(`${base}/jwks.json`);
  console.log("warm-up done; waiting 20s so Prometheus sees the series before the load...");
  await Bun.sleep(20_000);
}
let next = 0;
await Promise.all(
  Array.from({ length: CONC }, async () => {
    while (next++ < N) await (await fetch(`${base}/jwks.json`)).text();
  }),
);

const text = await (await fetch(`${base}/metrics`, { headers: { authorization: `Bearer ${token}` } })).text();
const buckets = text
  .split("\n")
  .filter((l) => l.startsWith("http_request_duration_seconds_bucket{") && l.includes('route="/jwks.json"'))
  .map((l) => [/le="([^"]+)"/.exec(l)![1]!, Number(l.split(" ").pop())] as const)
  .map(([le, n]) => [le === "+Inf" ? Infinity : Number(le), n] as const)
  .sort((a, b) => a[0] - b[0]);
const total = buckets.at(-1)![1];
function quantile(q: number) {
  // same linear interpolation as histogram_quantile
  const rank = q * total;
  let prev = [0, 0] as readonly [number, number];
  for (const b of buckets) {
    if (b[1] >= rank) return b[0] === Infinity ? prev[0] : prev[0] + (b[0] - prev[0]) * ((rank - prev[1]) / (b[1] - prev[1]));
    prev = b;
  }
  return NaN;
}
console.log({ requests: total, p50: quantile(0.5), p95: quantile(0.95), p99: quantile(0.99) });
if (!target && total !== N) process.exit(1); // against a running server counters are cumulative
if (target) {
  console.log("waiting 30s for scrapes; then asking Prometheus (increase over 3m, so a finished burst still counts)...");
  await Bun.sleep(30_000);
  const r = await fetch(
    "http://localhost:9090/api/v1/query?query=" +
      encodeURIComponent('histogram_quantile(0.95, sum by (le) (increase(http_request_duration_seconds_bucket{route="/jwks.json"}[3m])))'),
  )
    .then((x) => x.json())
    .catch(() => null);
  console.log("prometheus p95:", r?.data?.result?.[0]?.value?.[1] ?? "unavailable (stack not running)");
}
await c?.app.close();
process.exit(0);
