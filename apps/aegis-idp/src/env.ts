import { z } from "zod";
import { ipList } from "./common/ip-list";

const logLevel = z.enum(["trace", "debug", "info", "warn", "error", "fatal", "silent"]);
const ips = (v: string) => {
  try {
    ipList(v);
    return true;
  } catch {
    return false;
  }
};
/** an address with nothing after the host; empty = unset */
const origin = z.preprocess(
  (v) => (v === "" ? undefined : v),
  z
    .string()
    .url()
    .refine(
      (v) => /^https?:$/.test(new URL(v).protocol) && `${new URL(v).origin}/` === new URL(v).href,
      "must be like https://aegis.example.com",
    )
    .optional(),
);
/** a page people open from the sign-in pages */
const pageUrl = z.preprocess(
  (v) => (typeof v === "string" && !v.trim() ? undefined : v),
  z
    .string()
    .max(500)
    .url()
    .refine((v) => /^https:\/\//i.test(v), "must start with https://")
    .optional(),
);
const b64Key = z.string().refine((v) => Buffer.from(v, "base64").length === 32, "must be 32 bytes, base64");

export const EnvSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  PORT: z.coerce.number().default(3000),
  HOST: z.string().default("0.0.0.0"),
  TRUST_PROXY: z.coerce.number().int().min(0).default(0), // number of trusted proxy hops (1 behind Traefik/Dokploy); never `true`: that trusts a spoofable X-Forwarded-For
  // logs: readable lines on stdout, JSON lines in a rotated file (logs/aegis.<date>.<n>.log); each has its own level
  LOG_LEVEL: logLevel.default("debug"), // file
  CONSOLE_LOG_LEVEL: logLevel.default("info"),
  LOG_FILE: z.preprocess((v) => v !== "false" && v !== false, z.boolean()),
  LOG_DIR: z.string().min(1).default("logs"),
  LOG_RETENTION_DAYS: z.coerce.number().int().min(1).default(14), // files kept; one per day unless LOG_MAX_SIZE rotates earlier
  LOG_MAX_SIZE: z.preprocess(
    (v) => (v === "" ? undefined : v),
    z
      .string()
      .regex(/^\d+[kmg]$/, "e.g. 20m")
      .optional(),
  ),
  DATABASE_URL: z.string().url(),
  ISSUER: z.string().url(), // no default: it goes in every token and fixes the passkey domain (WEBAUTHN_RP_ID)
  /** optional, both or none: the console and the API on their own addresses. The ISSUER keeps the sign-in pages and OIDC.
   *  All three under one domain (aegis.x.com, api.aegis.x.com, auth.aegis.x.com): the console sends its cookie to the API */
  CONSOLE_URL: origin,
  API_URL: origin,
  /** optional: the "Ajuda" and "Privacidade" links under the sign-in pages. Without one, its link does not show */
  HELP_URL: pageUrl,
  PRIVACY_URL: pageUrl,
  /** optional: the console's "Feedback" button posts each message here as JSON. Without it, the button does not show */
  FEEDBACK_WEBHOOK_URL: pageUrl,
  /** what authenticator apps and passkey prompts show for the account. Saved on the person's device when they enroll */
  SERVICE_NAME: z.preprocess(
    (v) => (typeof v === "string" && !v.trim() ? undefined : v),
    // ":" separates the service from the account in an authenticator entry
    z
      .string()
      .trim()
      .max(64)
      .regex(/^[^:]*$/, "must not contain ':'")
      .default("Aegis Identity Provider"),
  ),
  // WebAuthn rpID: passkeys are bound to it forever, changing it invalidates every passkey. Default: ISSUER's hostname.
  WEBAUTHN_RP_ID: z.string().optional(),
  WEBAUTHN_ORIGINS: z.string().optional(), // comma-separated exact origins allowed in ceremonies. Default: ISSUER's origin
  KEY_ENCRYPTION_KEY: b64Key, // wraps private signing JWKs at rest
  METRICS_TOKEN: z.string().min(16).optional(),
  /** optional: send invitation emails. Without it the console shows the link to deliver by hand. */
  SMTP_HOST: z.preprocess((v) => (v === "" ? undefined : v), z.string().min(1).optional()),
  SMTP_PORT: z.preprocess((v) => (v === "" ? undefined : v), z.coerce.number().int().min(1).max(65535).default(587)), // 465 = TLS from the start, others use STARTTLS when offered
  SMTP_USER: z.preprocess((v) => (v === "" ? undefined : v), z.string().min(1).optional()),
  SMTP_PASSWORD: z.preprocess((v) => (v === "" ? undefined : v), z.string().min(1).optional()),
  MAIL_FROM: z.preprocess((v) => (v === "" ? undefined : v), z.string().min(3).optional()),
  /** optional: sign-in with Google (OAuth client of type "Web application"; its redirect URI is ISSUER/login/google/callback) */
  GOOGLE_CLIENT_ID: z.preprocess((v) => (v === "" ? undefined : v), z.string().min(1).optional()),
  GOOGLE_CLIENT_SECRET: z.preprocess((v) => (v === "" ? undefined : v), z.string().min(1).optional()),
  /** optional: shared rate-limit counters and read cache across replicas (in memory, per instance, without it). Empty = unset. */
  REDIS_URL: z.preprocess((v) => (v === "" ? undefined : v), z.string().url().optional()),
  ACCESS_TOKEN_TTL: z.coerce.number().default(300),
  REFRESH_TOKEN_TTL: z.coerce.number().default(60 * 60 * 24 * 30),
  SESSION_TTL: z.coerce.number().default(60 * 60 * 8),
  RATE_LIMIT_MAX: z.coerce.number().default(10), // per minute on login/token routes
  /** optional: addresses and ranges, comma separated, from where people with access to Aegis may use the console and its API */
  STAFF_ALLOWED_IPS: z.preprocess(
    (v) => (typeof v === "string" && !v.trim() ? undefined : v),
    z.string().max(4000).refine(ips, "must be IP addresses or ranges separated by commas, e.g. 203.0.113.7,10.8.0.0/24").optional(),
  ),
  // first account, with full access to Aegis, created at the first boot. The login is any name (root) or an email; with a name, nobody can ask
  // for a new password by email. Production requires 12+ characters. Empty = unset: compose passes them empty.
  SEED_OWNER_LOGIN: z.preprocess((v) => (v === "" ? undefined : v), z.string().min(1).max(254).toLowerCase().optional()),
  SEED_OWNER_PASSWORD: z.preprocess((v) => (v === "" ? undefined : v), z.string().min(1).max(256).optional()),
});
export type Env = z.infer<typeof EnvSchema>;

function checkSmtp(env: Env) {
  if (env.SMTP_HOST && !env.MAIL_FROM) throw new Error("MAIL_FROM is required with SMTP_HOST");
  if (!env.SMTP_USER !== !env.SMTP_PASSWORD) throw new Error("SMTP_USER and SMTP_PASSWORD go together");
  if (env.SMTP_USER && !env.SMTP_HOST) throw new Error("SMTP_HOST is required with SMTP_USER");
}

function checkSites(env: Env) {
  if (!env.CONSOLE_URL !== !env.API_URL) throw new Error("CONSOLE_URL and API_URL go together");
  if (!env.CONSOLE_URL || !env.API_URL) return;
  const all = [env.ISSUER, env.CONSOLE_URL, env.API_URL].map((u) => new URL(u));
  if (new Set(all.map((u) => u.host)).size !== 3) throw new Error("ISSUER, CONSOLE_URL and API_URL must be three different addresses");
  if (env.NODE_ENV === "production" && all.some((u) => u.protocol !== "https:"))
    throw new Error("ISSUER, CONSOLE_URL and API_URL must be https in production");
}

export function loadEnv(src: Record<string, string | undefined> = process.env): Env {
  const r = EnvSchema.safeParse(src);
  if (!r.success) throw new Error(`Invalid environment:\n${r.error.issues.map((i) => `  ${i.path.join(".")}: ${i.message}`).join("\n")}`);
  if (r.data.NODE_ENV === "production" && !r.data.METRICS_TOKEN) throw new Error("METRICS_TOKEN is required in production");
  if (!r.data.GOOGLE_CLIENT_ID !== !r.data.GOOGLE_CLIENT_SECRET) throw new Error("GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET go together");
  checkSmtp(r.data);
  checkSites(r.data);
  if (r.data.NODE_ENV === "production") {
    if (r.data.SEED_OWNER_PASSWORD && r.data.SEED_OWNER_PASSWORD.length < 12)
      throw new Error("SEED_OWNER_PASSWORD must have at least 12 characters in production");
  }
  return r.data;
}
