import { expect, test } from "bun:test";
import Fastify from "fastify";
import { observabilityPlugin, runChecks } from "../src/observability";
import { createMetrics } from "../src/observability/metrics";

const secret = "connect ECONNREFUSED db.internal:5432 user=aegis password=hunter2";
const checks = [
  { name: "database", run: async () => Promise.reject(new Error(secret)) },
  { name: "signing_key", run: async () => {} },
];

test("public /readyz: status and per-check ok/ms only, never the error text (it can name hosts, users)", async () => {
  const app = Fastify({ logger: false });
  await app.register(observabilityPlugin({ metrics: createMetrics(), checks }));
  const r = await app.inject({ method: "GET", url: "/readyz" });
  expect(r.statusCode).toBe(503);
  expect(r.json().status).toBe("not_ready");
  expect(r.json().checks.database.ok).toBe(false);
  expect(r.json().checks.signing_key.ok).toBe(true);
  expect(r.body).not.toContain("hunter2");
  expect(r.body).not.toContain("db.internal");
  expect(r.json().checks.database.error).toBeUndefined();
  await app.close();
});

test("runChecks (behind the staff-only /admin/health) keeps the error for the console's Saúde page", async () => {
  const r = await runChecks(checks);
  expect(r.ok).toBe(false);
  expect(r.checks.database?.error).toBe(secret);
});
