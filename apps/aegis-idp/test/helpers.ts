import "../src/common/root-env"; // first: the rest reads the environment

import { createHash, randomBytes } from "node:crypto";
import { Pool } from "pg";
import { buildApp } from "../src/app";
import { ALL_PERMISSIONS } from "../src/authorization";
import { bootstrap } from "../src/bootstrap";
import { memoryCache } from "../src/common/cache";
import type { Mailer } from "../src/common/mailer";
import { loadEnv } from "../src/env";
import type { GoogleClient } from "../src/federation";
import { SoftAuthenticator } from "./soft-authenticator";

export const ORIGIN = "https://auth.test";
export const newAuthenticator = () => new SoftAuthenticator(ORIGIN, "auth.test");
/** one software passkey per email, reused across test files (each file has its own database) */
export const authenticators = new Map<string, SoftAuthenticator>();

const ADMIN_URL = process.env.TEST_ADMIN_DATABASE_URL ?? "postgresql://aegis:aegis@localhost:5433/postgres";
const urlFor = (db: string) => ADMIN_URL.replace(/\/postgres$/, `/${db}`);
export const TEST_URL = urlFor("aegis_test");

/** Fresh database + migrations + app, once per test file. */
let n = 0;
export async function setup(
  overrides: Record<string, string> = {},
  logStream?: { write(line: string): void },
  extra: { mailer?: Mailer | null; google?: GoogleClient } = {},
) {
  const dbName = n++ === 0 ? "aegis_test" : `aegis_test_${n}`,
    url = urlFor(dbName);
  const admin = new Pool({ connectionString: ADMIN_URL });
  await admin.query(`DROP DATABASE IF EXISTS ${dbName} WITH (FORCE)`);
  await admin.query(`CREATE DATABASE ${dbName}`);
  await admin.end();
  const m = Bun.spawnSync([process.execPath, "x", "prisma", "migrate", "deploy"], {
    env: { ...process.env, DATABASE_URL: url },
    stderr: "pipe",
    stdout: "pipe",
  });
  if (m.exitCode !== 0) throw new Error(`migrate failed: ${m.stderr.toString()}${m.stdout.toString()}`);
  const env = loadEnv({
    NODE_ENV: "test",
    DATABASE_URL: url,
    ISSUER: "https://auth.test",
    LOG_LEVEL: process.env.TEST_LOG ?? "silent",
    CONSOLE_LOG_LEVEL: process.env.TEST_LOG ?? "silent", // TEST_LOG=debug shows logs on the console
    LOG_FILE: "false", // tests never write log files
    RATE_LIMIT_MAX: "1000",
    KEY_ENCRYPTION_KEY: randomBytes(32).toString("base64"),
    METRICS_TOKEN: "test-metrics-token-1234",
    SEED_OWNER_LOGIN: "owner@example.com",
    SEED_OWNER_PASSWORD: "owner-password-123",
    ...overrides,
  });
  // every suite runs through a JSON-serializing cache (like Redis): a missed invalidation or a lost Date fails the tests
  const cache = memoryCache();
  const { app, services } = await buildApp(env, { google: extra.google, logStream, cache, mailer: extra.mailer });
  await bootstrap(services, env, app.log);
  await app.ready();
  return { app, services, env, cache };
}
export type Ctx = Awaited<ReturnType<typeof setup>>;

let groups = 0;
/** Access to Aegis: full ("admin"), or a group of their own with these permissions (every one: the old "staff"). */
export async function giveAegis(c: Ctx, userId: string, what: "admin" | readonly string[] = ALL_PERMISSIONS) {
  const { db } = c.services;
  await db.aegisMember.create({ data: { userId, admin: what === "admin" } });
  if (what === "admin") return null;
  const g = await db.aegisGroup.create({ data: { name: `group ${++groups}`, permissions: [...what] } });
  await db.aegisGroupMember.create({ data: { groupId: g.id, userId } });
  return g.id;
}

/** Tiny cookie-jar client over fastify.inject. */
export class Client {
  jar = new Map<string, string>();
  csrf = "";
  constructor(private app: Ctx["app"]) {}
  async req(method: string, url: string, o: { json?: unknown; form?: Record<string, string>; headers?: Record<string, string> } = {}) {
    const headers: Record<string, string> = { ...o.headers };
    if (this.jar.size) headers.cookie = [...this.jar].map(([k, v]) => `${k}=${v}`).join("; ");
    if (this.csrf) headers["x-csrf-token"] = this.csrf;
    if (o.form) headers["content-type"] = "application/x-www-form-urlencoded";
    const res = await this.app.inject({
      method: method as "GET",
      url,
      headers,
      payload: o.form ? new URLSearchParams(o.form).toString() : (o.json as object | undefined),
    });
    for (const c of res.cookies) {
      if (c.value) this.jar.set(c.name, c.value);
      else this.jar.delete(c.name);
    }
    return res;
  }
  /** Password sign-in. A restricted session (a user with a passkey, or in an org that demands one) steps up like a
   *  browser would: with the user's software passkey, enrolled on first use. */
  async login(email: string, password: string) {
    const r = await this.req("POST", "/admin/session", { json: { email, password } });
    if (r.statusCode !== 200) throw new Error(`login failed ${r.body}`);
    this.csrf = r.json().csrfToken;
    const { mfa } = r.json();
    if (mfa.required && !mfa.satisfied) {
      if (!authenticators.has(email)) authenticators.set(email, newAuthenticator());
      await this.stepUp(authenticators.get(email)!);
    }
    return this;
  }
  /** Gives the signed-in person a software passkey, which the next `login` with this email uses. */
  async enroll(email: string) {
    const a = newAuthenticator();
    authenticators.set(email, a);
    return this.stepUp(a);
  }
  /** CSRF token for a browser that has no session yet (the login page carries one). */
  async pageCsrf() {
    const page = await this.req("GET", "/login");
    this.csrf = /name="_csrf" value="([^"]+)"/.exec(page.body)![1]!;
    return this.csrf;
  }
  async passkeyLogin(a: SoftAuthenticator, returnTo?: string) {
    if (!this.csrf) await this.pageCsrf();
    const o = await this.req("POST", "/auth/passkey/options");
    const v = await this.req("POST", "/auth/passkey/verify", {
      json: { response: a.get(o.json()), ...(returnTo ? { return_to: returnTo } : {}) },
    });
    if (v.statusCode !== 200) throw new Error(`passkey login failed ${v.body}`);
    this.csrf = v.json().csrfToken;
    return this;
  }
  /** Confirms with `a` (or registers it as the first passkey) and upgrades the current session. */
  async stepUp(a: SoftAuthenticator) {
    const o = await this.req("POST", "/auth/stepup/options");
    if (o.statusCode !== 200) throw new Error(`stepup options failed ${o.body}`);
    const { mode, options } = o.json();
    const v = await this.req("POST", "/auth/stepup/verify", {
      json: { response: mode === "register" ? a.create(options) : a.get(options) },
    });
    if (v.statusCode !== 200) throw new Error(`stepup failed ${v.body}`);
    this.csrf = v.json().csrfToken;
    return this;
  }
}

export const pkce = () => {
  const verifier = randomBytes(32).toString("base64url");
  return { verifier, challenge: createHash("sha256").update(verifier).digest("base64url") };
};
