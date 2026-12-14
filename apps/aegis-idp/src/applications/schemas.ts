import { z } from "zod";
import { ex } from "../common/openapi";
import { segment, uuid } from "../common/schemas";

const LOOPBACK = new Set(["localhost", "127.0.0.1", "[::1]"]);
/** Absolute URI, no fragment; https only (http allowed for loopback dev). */
export const redirectUri = z
  .string()
  .max(2000)
  .refine((v) => {
    try {
      const u = new URL(v);
      return !u.hash && (u.protocol === "https:" || (u.protocol === "http:" && LOOPBACK.has(u.hostname)));
    } catch {
      return false;
    }
  }, "must be an absolute https URI (http only for localhost) without fragment");

export const appDto = z.object({
  id: uuid,
  slug: z.string(),
  name: z.string(),
  clientId: z.string(),
  confidential: z.boolean(),
  redirectUris: z.array(z.string()),
  postLogoutRedirectUris: z.array(z.string()),
  requireMfa: z.boolean(),
  createdAt: z.date(),
});
export const createAppBody = ex(
  z.object({
    slug: segment,
    name: z.string().min(1).max(120),
    confidential: z.boolean().default(false),
    redirectUris: z.array(redirectUri).min(1).max(20),
    postLogoutRedirectUris: z.array(redirectUri).max(20).default([]),
    requireMfa: z.boolean().default(false).describe("require a passkey (MFA) for every sign-in to this app"),
  }),
  {
    slug: "uoe",
    name: "UOE",
    confidential: true,
    redirectUris: ["https://uoe.falevox.com.br/callback"],
    postLogoutRedirectUris: ["https://uoe.falevox.com.br/"],
    requireMfa: false,
  },
);
export const updateAppBody = z
  .object({
    requireMfa: z.boolean().optional(),
    name: z.string().min(1).max(120).optional(),
    redirectUris: z.array(redirectUri).min(1).max(20).optional(),
    postLogoutRedirectUris: z.array(redirectUri).max(20).optional(),
  })
  .strict(); // slug is immutable: any attempt is a validation error
export const secretResponse = appDto.extend({ clientSecret: z.string().nullable().describe("shown once") });
