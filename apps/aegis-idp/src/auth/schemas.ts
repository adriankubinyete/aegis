import { z } from "zod";
import { returnTo, uuid } from "../common/schemas";

/** `level`: what /authorize needs (phr = passkey only). */
export const stepupQuery = z.object({ return_to: returnTo.optional(), level: z.enum(["mfa", "phr"]).default("mfa") });
export const loginQuery = z.object({
  return_to: returnTo.optional(),
  /** how the trip to Google ended */
  google: z.enum(["failed", "canceled", "unknown", "taken", "confirm"]).optional().catch(undefined),
  /** why the console sent the person here */
  reason: z.enum(["out", "expired"]).optional().catch(undefined),
});
export const loginForm = z.object({
  email: z.string().max(254),
  password: z.string().min(1).max(256),
  return_to: returnTo.optional(),
  google: z.literal("confirm").optional().describe("connect the Google account waiting in the cookie"),
  _csrf: z.string().max(200).optional(),
});
/** base64url of 32 bytes: a SHA-256, or a random secret */
const b64url32 = z.string().regex(/^[\w-]{43}$/);
export const consoleQuery = z.object({
  to: returnTo.default("/").describe("the page of the console to go back to"),
  challenge: b64url32.describe("PKCE S256: only the tab that asked can use the code"),
  reason: z.enum(["expired"]).optional().catch(undefined),
});
export const exchangeBody = z.object({ code: b64url32, verifier: b64url32 });
export const exchangeDto = z.object({
  signedInWith: z
    .enum(["password", "passkey", "totp", "recovery", "google"])
    .nullable()
    .describe("how the person signed in, when it was just now; null when they were already signed in"),
});
export const addFactorParams = z.object({ factor: z.enum(["passkey", "totp", "google"]) });
export const addFactorQuery = z.object({ return_to: returnTo.default("/console/profile") });

export const sessionBody = z.object({ email: z.string().max(254), password: z.string().min(1).max(256) });
export const sessionDto = z.object({
  userId: uuid,
  email: z.string(),
  name: z.string(),
  avatarUpdatedAt: z.date().nullable().describe("the user's picture: /users/{userId}/avatar?v=<epoch ms>, null = none"),
  createdAt: z.date().describe("when the account was created"),
  emailVerifiedAt: z.date().nullable().describe("when the person proved the email is theirs; null = not yet, or a plain login name"),
  csrfToken: z.string(),
  mailEnabled: z.boolean().describe("the server can send email (SMTP_HOST is set)"),
  feedbackEnabled: z.boolean().describe("the Feedback button can send (FEEDBACK_WEBHOOK_URL is set): POST /me/feedback"),
  refusedIp: z
    .string()
    .nullable()
    .describe("not null: someone with access to Aegis, outside STAFF_ALLOWED_IPS; every management route answers `403 ip_not_allowed`"),
  mfa: z.object({
    required: z
      .boolean()
      .describe("a password-only session is restricted: the user has enrolled a second factor, or an organization of theirs demands one"),
    satisfied: z.boolean().describe("this session proved a second factor (level mfa or phr: amr contains otp or hwk)"),
    passkeys: z.number().int().describe("number of registered passkeys"),
    totp: z.boolean().describe("an authenticator app (TOTP) is enrolled"),
    recoveryCodes: z.number().int().describe("unused recovery codes left"),
  }),
});
