import { expect, test } from "bun:test";
import { randomBytes } from "node:crypto";
import Fastify from "fastify";
import { buildApp } from "../src/app";
import { observabilityPlugin, runChecks } from "../src/observability";
import { createMetrics } from "../src/observability/metrics";
import { setup } from "./helpers";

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

test("a database restored with another KEY_ENCRYPTION_KEY is not ready: nothing could be signed", async () => {
  const c = await setup();
  const ready = (app: typeof c.app) => app.inject({ method: "GET", url: "/readyz", headers: { host: "auth.test" } });
  expect((await ready(c.app)).statusCode).toBe(200);
  const other = await buildApp({ ...c.env, KEY_ENCRYPTION_KEY: randomBytes(32).toString("base64") });
  const r = await ready(other.app);
  expect(r.statusCode).toBe(503);
  expect(r.json().checks).toMatchObject({ database: { ok: true }, migrations: { ok: true }, signing_key: { ok: false } });
  await other.app.close();
  await c.app.close();
});
