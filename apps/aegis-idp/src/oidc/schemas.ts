import { z } from "zod";

const s = z.string().max(2048);
export const authorizeQuery = z.object({
  client_id: s.optional(),
  redirect_uri: s.optional(),
  response_type: s.optional(),
  scope: s.optional(),
  state: s.optional(),
  nonce: s.optional(),
  code_challenge: s.optional(),
  code_challenge_method: s.optional(),
  prompt: s.optional().describe("`login`: ask who the person is again; `none`: never show a page"),
  max_age: s.optional().describe("seconds: ask again when the last sign-in (`auth_time`) is older"),
  auth_after: s.optional().describe("internal: a sign-in after this moment (ms) satisfies prompt=login or max_age"),
  acr_values: s.optional().describe("space-separated; `urn:aegis:acr:mfa` requires a passkey for this sign-in"),
  org: s.optional().describe("Aegis extension: slug of the organization to sign in to"),
  picked: s.optional().describe("internal: `org` was chosen in Aegis, not by the application"),
});
export const tokenBody = z.object({
  grant_type: s,
  code: s.optional(),
  redirect_uri: s.optional(),
  code_verifier: s.optional(),
  refresh_token: s.optional(),
  client_id: s.optional(),
  client_secret: s.optional(),
  scope: s.optional(),
});
export const logoutQuery = z.object({
  id_token_hint: z.string().max(8192).optional(),
  post_logout_redirect_uri: s.optional(),
  state: s.optional(),
  client_id: s.optional(),
});
export const tokenResponse = z.object({
  access_token: z.string(),
  token_type: z.literal("Bearer"),
  expires_in: z.number(),
  scope: z.string(),
  id_token: z.string().optional(),
  refresh_token: z.string().optional(),
});
export const oauthError = z.object({ error: z.string(), error_description: z.string().optional() });
export const userinfoResponse = z.object({
  sub: z.string(),
  name: z.string().optional(),
  picture: z.string().optional().describe("address of the person's picture; absent without one"),
  email: z.string().optional(),
  email_verified: z.boolean().optional(),
  org_id: z.string(),
  org_slug: z.string(),
  org_role: z.string(),
});

/** Source of truth for the token claims; exported into the OpenAPI components so `packages/contracts` is generated from it. */
export const accessTokenClaims = z.object({
  iss: z.string(),
  sub: z.string(),
  aud: z.string().describe("the application's client_id"),
  exp: z.number(),
  iat: z.number(),
  jti: z.string(),
  sid: z.string(),
  client_id: z.string(),
  scope: z.string(),
  auth_time: z.number(),
  org_id: z.string(),
  org_slug: z.string(),
  org_role: z.enum(["OWNER", "ADMIN", "MEMBER"]),
  roles: z.array(z.string()),
  permissions: z.array(z.string()).describe("<app-slug>:<resource>:<action>, audience app only"),
  amr: z.array(z.string()),
  acr: z.enum(["urn:aegis:acr:password", "urn:aegis:acr:mfa", "urn:aegis:acr:phr"]),
});
