import { expect, test } from "bun:test";
import { EventEmitter } from "node:events";
import { existsSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createLogger, watchFileErrors } from "../src/common/logger";
import { loadEnv } from "../src/env";

const base = {
  DATABASE_URL: "postgresql://x@localhost/x",
  ISSUER: "https://auth.example.com",
  KEY_ENCRYPTION_KEY: Buffer.alloc(32).toString("base64"),
};
const settle = () => new Promise((r) => setTimeout(r, 200));

test("with logStream: raw pino JSON, secrets redacted", async () => {
  const lines: string[] = [];
  const log = await createLogger(loadEnv(base), { logStream: { write: (l) => void lines.push(l) } });
  log.info({ user: { password: "hunter2-secret" } }, "hello");
  const j = JSON.parse(lines[0]!);
  expect(j.msg).toBe("hello");
  expect(j.user.password).toBe("[redacted]");
});

test("console and file have their own levels; the file is JSON with a dated name", async () => {
  const dir = mkdtempSync(join(tmpdir(), "aegis-logs-"));
  const out: string[] = [];
  const env = loadEnv({ ...base, LOG_DIR: dir, LOG_LEVEL: "debug", CONSOLE_LOG_LEVEL: "warn" });
  const log = await createLogger(env, { out: { write: (s) => void out.push(s) } });
  expect(log.level).toBe("debug");
  log.debug("d");
  log.info("i");
  log.warn("w");
  log.trace("t");
  log.flush();
  await settle();
  const files = readdirSync(dir);
  expect(files).toHaveLength(1);
  expect(files[0]).toMatch(/^aegis\.\d{4}-\d{2}-\d{2}\.1\.log$/);
  const msgs = readFileSync(join(dir, files[0]!), "utf8")
    .trim()
    .split("\n")
    .map((l) => JSON.parse(l).msg);
  expect(msgs).toEqual(["d", "i", "w"]);
  expect(out).toHaveLength(1);
  expect(out[0]).toContain(" w");
});

test("LOG_FILE=false writes no file", async () => {
  const dir = join(mkdtempSync(join(tmpdir(), "aegis-logs-")), "none");
  const log = await createLogger(loadEnv({ ...base, LOG_DIR: dir, LOG_FILE: "false" }), { out: { write: () => {} } });
  log.info("x");
  await settle();
  expect(existsSync(dir)).toBe(false);
});

test("the access line carries the http namespace", async () => {
  const { buildApp } = await import("../src/app");
  const lines: string[] = [];
  const { app } = await buildApp(loadEnv(base), { logStream: { write: (l) => void lines.push(l) }, mailer: null });
  await app.inject({ method: "GET", url: "/healthz" });
  await app.close();
  const access = lines.map((l) => JSON.parse(l)).find((j) => j.msg === "request");
  expect(access).toMatchObject({ ns: "http", route: "/healthz", status: 200 });
});

test("retention also removes files left by earlier runs", async () => {
  const dir = mkdtempSync(join(tmpdir(), "aegis-logs-"));
  for (const d of ["2026-01-01", "2026-01-02", "2026-01-03"]) writeFileSync(join(dir, `aegis.${d}.1.log`), "{}\n");
  const env = loadEnv({ ...base, LOG_DIR: dir, LOG_MAX_SIZE: "1k", LOG_RETENTION_DAYS: "2", CONSOLE_LOG_LEVEL: "silent" });
  const log = await createLogger(env, { out: { write: () => {} } });
  for (let i = 0; i < 60; i++) {
    log.info({ i, pad: "x".repeat(80) }, "fill");
    if (i % 10 === 0) await settle(); // pino-roll checks the size between writes, not on each one
  }
  await settle();
  log.flush();
  await settle();
  const files = readdirSync(dir);
  expect(files.some((f) => f.startsWith("aegis.2026-01-"))).toBe(false);
  expect(files.length).toBeLessThanOrEqual(2);
});

test("a file error is reported once and never thrown", () => {
  const stream = new EventEmitter();
  const seen: string[] = [];
  watchFileErrors(stream, (e) => seen.push(e.message));
  expect(() => stream.emit("error", new Error("ENOSPC"))).not.toThrow();
  stream.emit("error", new Error("ENOSPC again"));
  expect(seen).toEqual(["ENOSPC"]);
});
