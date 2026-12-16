import { createHash, randomBytes } from "node:crypto";
import type { AccessTokenClaims, TokenResponse } from "@aegis/contracts";
import { createRemoteJWKSet, jwtVerify } from "jose";

export { type AddedMember, AegisApiError, type AppMember, type AppOrg, createProvisioning } from "./provisioning";
export { verifyWebhook, type WebhookEvent } from "./webhook";

export type AegisConfig = {
  issuer: string;
  clientId: string;
  redirectUri: string;
  clientSecret?: string;
  /** default: openid profile email offline_access */ scope?: string;
};

/** Minimal OIDC relying-party helper: Authorization Code + PKCE (S256), refresh, and access-token verification via JWKS. */
export function createAegis(cfg: AegisConfig) {
  const issuer = cfg.issuer.replace(/\/$/, "");
  const jwks = createRemoteJWKSet(new URL(`${issuer}/jwks.json`));

  async function token(form: Record<string, string>) {
    const body = new URLSearchParams({ client_id: cfg.clientId, ...form });
    const headers: Record<string, string> = { "content-type": "application/x-www-form-urlencoded" };
    if (cfg.clientSecret)
      headers.authorization = `Basic ${Buffer.from(`${encodeURIComponent(cfg.clientId)}:${encodeURIComponent(cfg.clientSecret)}`).toString("base64")}`;
    const res = await fetch(`${issuer}/token`, { method: "POST", headers, body });
    const json = await res.json();
    if (!res.ok) throw new Error(`aegis token error: ${json.error} ${json.error_description ?? ""}`);
    return json as TokenResponse;
  }

  return {
    /** Returns the URL to redirect the browser to, plus the values you must keep (session) for the callback. */
    authorizeUrl(opts: { org?: string } = {}) {
      const verifier = randomBytes(32).toString("base64url");
      const state = randomBytes(16).toString("base64url"),
        nonce = randomBytes(16).toString("base64url");
      const q = new URLSearchParams({
        response_type: "code",
        client_id: cfg.clientId,
        redirect_uri: cfg.redirectUri,
        scope: cfg.scope ?? "openid profile email offline_access",
        state,
        nonce,
        code_challenge: createHash("sha256").update(verifier).digest("base64url"),
        code_challenge_method: "S256",
      });
      if (opts.org) q.set("org", opts.org);
      return { url: `${issuer}/authorize?${q}`, state, nonce, verifier };
    },
    /** Call from your redirect_uri handler. Checks state + iss, exchanges the code, verifies the id_token nonce. */
    async handleCallback(params: URLSearchParams, saved: { state: string; nonce: string; verifier: string }) {
      if (params.get("error")) throw new Error(`aegis authorize error: ${params.get("error")} ${params.get("error_description") ?? ""}`);
      if (params.get("state") !== saved.state) throw new Error("state mismatch");
      if (params.get("iss") !== issuer) throw new Error("issuer mismatch");
      const tokens = await token({
        grant_type: "authorization_code",
        code: params.get("code")!,
        redirect_uri: cfg.redirectUri,
        code_verifier: saved.verifier,
      });
      if (tokens.id_token) {
        const { payload } = await jwtVerify(tokens.id_token, jwks, { issuer, audience: cfg.clientId });
        if (payload.nonce !== saved.nonce) throw new Error("nonce mismatch");
      }
      return tokens;
    },
    refresh: (refreshToken: string) => token({ grant_type: "refresh_token", refresh_token: refreshToken }),
    /** Verifies signature, issuer, audience (= your client_id), expiry and token type. */
    async verifyAccessToken(jwt: string) {
      const { payload, protectedHeader } = await jwtVerify(jwt, jwks, { issuer, audience: cfg.clientId, algorithms: ["RS256"] });
      if (protectedHeader.typ !== "at+jwt") throw new Error("not an access token");
      return payload as unknown as AccessTokenClaims;
    },
    logoutUrl: (idTokenHint: string, postLogoutRedirectUri?: string) => {
      const q = new URLSearchParams({ id_token_hint: idTokenHint });
      if (postLogoutRedirectUri) q.set("post_logout_redirect_uri", postLogoutRedirectUri);
      return `${issuer}/logout?${q}`;
    },
  };
}

/** Aegis never interprets permissions; apps decide. This is just a membership check on the claim. */
export const can = (claims: { permissions: string[] }, key: string) => claims.permissions.includes(key);
