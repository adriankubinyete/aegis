import { createHash, randomBytes } from "node:crypto";
import { createRemoteJWKSet, jwtVerify } from "jose";
import type { AccessTokenClaims, TokenResponse } from "./types.js";

export { type AddedMember, AegisApiError, type AppMember, type AppOrg, createProvisioning } from "./provisioning.js";
export type { AccessTokenClaims, TokenResponse } from "./types.js";
export { verifyWebhook, type WebhookEvent } from "./webhook.js";

export type AegisConfig = {
  issuer: string;
  clientId: string;
  redirectUri: string;
  clientSecret?: string;
  /** default: openid profile email offline_access */ scope?: string;
};

/** seconds the clocks of your server and of Aegis may differ */
const CLOCK_SKEW = 10;
const LOGOUT_EVENT = "http://schemas.openid.net/event/backchannel-logout";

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

  async function checkIdToken(idToken: string | undefined, saved: { nonce: string; authAfter?: number }) {
    if (!idToken) {
      if (saved.authAfter !== undefined) throw new Error("no id_token to check the sign-in time");
      return;
    }
    const { payload } = await jwtVerify(idToken, jwks, { issuer, audience: cfg.clientId });
    if (payload.nonce !== saved.nonce) throw new Error("nonce mismatch");
    if (saved.authAfter !== undefined && !(Number(payload.auth_time) >= saved.authAfter - CLOCK_SKEW))
      throw new Error("the person did not sign in again");
    // Google may let someone in without asking for anything: alone, it does not prove who is there now
    const amr = payload.amr as string[] | undefined;
    if (saved.authAfter !== undefined && amr?.length && amr.every((a) => a === "fed")) throw new Error("the person did not sign in again");
  }

  return {
    /** Returns the URL to redirect the browser to, plus the values you must keep (session) for the callback. */
    authorizeUrl(
      opts: {
        org?: string;
        /** ask who the person is again when they signed in more than this many seconds ago; 0: always */
        maxAge?: number;
      } = {},
    ) {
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
      if (opts.maxAge === 0) q.set("prompt", "login");
      else if (opts.maxAge !== undefined) q.set("max_age", String(opts.maxAge));
      const authAfter = opts.maxAge === undefined ? undefined : Math.floor(Date.now() / 1000) - opts.maxAge;
      return { url: `${issuer}/authorize?${q}`, state, nonce, verifier, authAfter };
    },
    /**
     * Call from your redirect_uri handler. Checks state + iss, exchanges the code, verifies the id_token nonce and, when
     * `maxAge` was used, that the person really signed in again (the URL went through their browser, which can change it).
     * Who it was is yours to check: compare `sub` with the person you asked.
     */
    async handleCallback(params: URLSearchParams, saved: { state: string; nonce: string; verifier: string; authAfter?: number }) {
      if (params.get("error")) throw new Error(`aegis authorize error: ${params.get("error")} ${params.get("error_description") ?? ""}`);
      if (params.get("state") !== saved.state) throw new Error("state mismatch");
      if (params.get("iss") !== issuer) throw new Error("issuer mismatch");
      const tokens = await token({
        grant_type: "authorization_code",
        code: params.get("code")!,
        redirect_uri: cfg.redirectUri,
        code_verifier: saved.verifier,
      });
      await checkIdToken(tokens.id_token, saved);
      return tokens;
    },
    refresh: (refreshToken: string) => token({ grant_type: "refresh_token", refresh_token: refreshToken }),
    /** Verifies signature, issuer, audience (= your client_id), expiry and token type. */
    async verifyAccessToken(jwt: string) {
      const { payload, protectedHeader } = await jwtVerify(jwt, jwks, { issuer, audience: cfg.clientId, algorithms: ["RS256"] });
      if (protectedHeader.typ !== "at+jwt") throw new Error("not an access token");
      return payload as unknown as AccessTokenClaims;
    },
    /**
     * For the address Aegis calls when a person signs out (form field `logout_token`). Throws if it is not from Aegis.
     * End every session you keep with this `sid`, and answer 200 even when there is none.
     */
    async verifyLogoutToken(jwt: string) {
      const { payload, protectedHeader } = await jwtVerify(jwt, jwks, {
        issuer,
        audience: cfg.clientId,
        algorithms: ["RS256"],
        clockTolerance: CLOCK_SKEW,
        requiredClaims: ["iat", "exp", "jti", "sub", "sid", "events"],
      });
      const events = payload.events as Record<string, unknown> | null;
      if (protectedHeader.typ !== "logout+jwt" || !events?.[LOGOUT_EVENT] || "nonce" in payload) throw new Error("not a logout token");
      return { sub: payload.sub!, sid: payload.sid as string };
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
