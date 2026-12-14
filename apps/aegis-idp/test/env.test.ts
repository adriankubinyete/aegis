import { expect, test } from "bun:test";
import { loadEnv } from "../src/env";

const base = {
  DATABASE_URL: "postgresql://x@localhost/x",
  KEY_ENCRYPTION_KEY: Buffer.alloc(32).toString("base64"),
  METRICS_TOKEN: "metrics-token-1234567890",
};

test("development accepts the short seed owner root / aegis", () => {
  const env = loadEnv({ ...base, NODE_ENV: "development", SEED_OWNER_EMAIL: "root", SEED_OWNER_PASSWORD: "aegis" });
  expect(env.SEED_OWNER_EMAIL).toBe("root");
});

test("production requires an email and 12+ characters for the seed owner", () => {
  const prod = { ...base, NODE_ENV: "production" };
  expect(() => loadEnv({ ...prod, SEED_OWNER_EMAIL: "root", SEED_OWNER_PASSWORD: "long-enough-password" })).toThrow(/must be an email/);
  expect(() => loadEnv({ ...prod, SEED_OWNER_EMAIL: "owner@example.com", SEED_OWNER_PASSWORD: "aegis" })).toThrow(/12 characters/);
  expect(loadEnv({ ...prod, SEED_OWNER_EMAIL: "owner@example.com", SEED_OWNER_PASSWORD: "long-enough-password" }).NODE_ENV).toBe(
    "production",
  );
});
