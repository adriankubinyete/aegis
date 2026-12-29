import { z } from "zod";
import { ex } from "../common/openapi";
import { segment, uuid } from "../common/schemas";

/** Absolute http or https URI, no fragment. Plain http is allowed (internal hosts without TLS): the owner chose it. */
export const redirectUri = z
  .string()
  .max(2000)
  .refine((v) => {
    try {
      const u = new URL(v);
      return !u.hash && (u.protocol === "https:" || u.protocol === "http:");
    } catch {
      return false;
    }
  }, "must be an absolute http or https URI without fragment");

export const appKind = z
  .enum(["CONTROLLED", "INTEGRATED"])
  .describe(
    "CONTROLLED: Aegis says who enters and what each one may do. INTEGRATED: Aegis only signs people in; tokens carry no roles and no permissions",
  );
export const appDto = z.object({
  id: uuid,
  slug: z.string(),
  name: z.string(),
  kind: appKind,
  clientId: z.string(),
  confidential: z.boolean(),
  clientSecretHint: z
    .string()
    .nullable()
    .describe("the client secret's first characters (aegis_cs_ and 4 more); null: a public client or a secret made before this field"),
  redirectUris: z.array(z.string()),
  postLogoutRedirectUris: z.array(z.string()),
  backchannelLogoutUri: z
    .string()
    .nullable()
    .describe("its server hears here that a session ended (OpenID Connect Back-Channel Logout); null: it is not told"),
  requireMfa: z.boolean(),
  brandColor: z.string().nullable().describe("the sign-in pages and emails take this app's icon, name and color; null: the Aegis look"),
  googleLogin: z.boolean().describe("its sign-in page offers Google, when the server has it"),
  provisioning: z.boolean().describe("its server may manage organizations and members through /v1"),
  status: z.enum(["ACTIVE", "SUSPENDED"]).describe("SUSPENDED: no sign-in and no token until reactivated"),
  createdAt: z.date(),
  iconUrl: z.string().nullable().describe("public URL of the icon (same origin as the API), or null"),
});
export { imageBody as iconBody } from "../common/images";
export const createAppBody = ex(
  z.object({
    slug: segment,
    name: z.string().min(1).max(120),
    kind: appKind.default("CONTROLLED"),
    confidential: z.boolean().default(false),
    redirectUris: z.array(redirectUri).min(1).max(20),
    postLogoutRedirectUris: z.array(redirectUri).max(20).default([]),
    requireMfa: z.boolean().default(false).describe("require a passkey (MFA) for every sign-in to this app"),
  }),
  {
    slug: "uoe",
    name: "UOE",
    kind: "CONTROLLED",
    confidential: true,
    redirectUris: ["https://app.example.com/callback"],
    postLogoutRedirectUris: ["https://app.example.com/"],
    requireMfa: false,
  },
);
export const updateAppBody = z
  .object({
    requireMfa: z.boolean().optional(),
    brandColor: z
      .string()
      .regex(/^#[0-9a-fA-F]{6}$/, "must be #rrggbb")
      .nullable()
      .optional()
      .describe("#rrggbb: the sign-in pages and emails take this app's icon, name and color; null: the Aegis look"),
    googleLogin: z.boolean().optional().describe("offer Google on its sign-in page (Google shows the name of the Aegis project there)"),
    provisioning: z.boolean().optional().describe("let its server manage organizations and members through /v1 (needs a client secret)"),
    name: z.string().min(1).max(120).optional(),
    kind: appKind.optional(),
    redirectUris: z.array(redirectUri).min(1).max(20).optional(),
    postLogoutRedirectUris: z.array(redirectUri).max(20).optional(),
    backchannelLogoutUri: redirectUri
      .refine((v) => !/^https?:\/\/[^/?]*@/i.test(v), "must not carry credentials")
      .nullable()
      .optional()
      .describe("its server hears here that a session ended (OpenID Connect Back-Channel Logout); null: it is not told"),
  })
  .strict(); // slug is immutable: any attempt is a validation error
export const secretResponse = appDto.extend({ clientSecret: z.string().nullable().describe("shown once") });
