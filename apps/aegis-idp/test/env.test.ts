import { expect, test } from "bun:test";
import { loadEnv } from "../src/env";

const base = {
  DATABASE_URL: "postgresql://x@localhost/x",
  ISSUER: "https://auth.example.com",
  KEY_ENCRYPTION_KEY: Buffer.alloc(32).toString("base64"),
  METRICS_TOKEN: "metrics-token-1234567890",
};

test("development accepts the short seed owner root / aegis", () => {
  const env = loadEnv({ ...base, NODE_ENV: "development", SEED_OWNER_LOGIN: "root", SEED_OWNER_PASSWORD: "aegis" });
  expect(env.SEED_OWNER_LOGIN).toBe("root");
});

test("production requires an email and 12+ characters for the seed owner", () => {
  const prod = { ...base, NODE_ENV: "production" };
  expect(loadEnv({ ...prod, SEED_OWNER_LOGIN: "Root", SEED_OWNER_PASSWORD: "long-enough-password" }).SEED_OWNER_LOGIN).toBe("root");
  expect(() => loadEnv({ ...prod, STAFF_ALLOWED_IPS: "10.0.0.0/8, office" })).toThrow(/STAFF_ALLOWED_IPS/);
  expect(loadEnv({ ...prod, STAFF_ALLOWED_IPS: "" }).STAFF_ALLOWED_IPS).toBeUndefined();
  expect(loadEnv({ ...prod, SERVICE_NAME: "" }).SERVICE_NAME).toBe("Aegis Identity Provider");
  expect(loadEnv({ ...prod, SERVICE_NAME: " Acme Login " }).SERVICE_NAME).toBe("Acme Login");
  expect(() => loadEnv({ ...prod, SERVICE_NAME: "Acme: Login" })).toThrow(/SERVICE_NAME/);
  expect(loadEnv({ ...prod, HELP_URL: "", PRIVACY_URL: "https://example.com/p" })).toMatchObject({ HELP_URL: undefined });
  expect(() => loadEnv({ ...prod, HELP_URL: "javascript:alert(1)" })).toThrow(/HELP_URL/);
  // what docker-compose.yml passes when they are not set
  expect(loadEnv({ ...prod, SEED_OWNER_LOGIN: "", SEED_OWNER_PASSWORD: "" }).SEED_OWNER_LOGIN).toBeUndefined();
  expect(() => loadEnv({ ...prod, SEED_OWNER_LOGIN: "owner@example.com", SEED_OWNER_PASSWORD: "aegis" })).toThrow(/12 characters/);
  expect(loadEnv({ ...prod, SEED_OWNER_LOGIN: "owner@example.com", SEED_OWNER_PASSWORD: "long-enough-password" }).NODE_ENV).toBe(
    "production",
  );
});

test("SMTP: port 587 by default, empty values are unset, incomplete settings are refused", () => {
  const smtp = { ...base, SMTP_HOST: "smtp.example.com", MAIL_FROM: "Aegis <a@example.com>" };
  expect(loadEnv({ ...smtp, SMTP_PORT: "", SMTP_USER: "", SMTP_PASSWORD: "" })).toMatchObject({ SMTP_PORT: 587, SMTP_USER: undefined });
  expect(loadEnv({ ...smtp, SMTP_PORT: "465", SMTP_USER: "a@example.com", SMTP_PASSWORD: "p@ss:/word" })).toMatchObject({
    SMTP_PORT: 465,
    SMTP_PASSWORD: "p@ss:/word",
  });
  expect(() => loadEnv({ ...smtp, MAIL_FROM: "" })).toThrow(/MAIL_FROM is required/);
  expect(() => loadEnv({ ...smtp, SMTP_USER: "a@example.com" })).toThrow(/go together/);
  expect(() => loadEnv({ ...base, SMTP_USER: "a@example.com", SMTP_PASSWORD: "x" })).toThrow(/SMTP_HOST is required/);
});

test("ISSUER has no default: it fixes the passkey domain, so it is set on purpose", () => {
  expect(() => loadEnv({ ...base, ISSUER: undefined })).toThrow(/ISSUER/);
});
