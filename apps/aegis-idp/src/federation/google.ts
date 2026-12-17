import { createRemoteJWKSet, jwtVerify } from "jose";
import type { GoogleClient } from "./contract";

export type GoogleConfig = {
  clientId: string;
  clientSecret: string;
  redirectUri: string;
  /** tests only */
  endpoints?: { authorize: string; token: string; jwks: string; issuer: string };
};
// https://accounts.google.com/.well-known/openid-configuration
const GOOGLE = {
  authorize: "https://accounts.google.com/o/oauth2/v2/auth",
  token: "https://oauth2.googleapis.com/token",
  jwks: "https://www.googleapis.com/oauth2/v3/certs",
  issuer: "https://accounts.google.com",
};

export function googleClient(cfg: GoogleConfig): GoogleClient {
  const at = cfg.endpoints ?? GOOGLE;
  const jwks = createRemoteJWKSet(new URL(at.jwks));
  return {
    authorizeUrl: ({ state, nonce, challenge }) =>
      `${at.authorize}?${new URLSearchParams({
        client_id: cfg.clientId,
        redirect_uri: cfg.redirectUri,
        response_type: "code",
        scope: "openid email",
        state,
        nonce,
        code_challenge: challenge,
        code_challenge_method: "S256",
        prompt: "select_account", // never in silence with whoever left Google open on a shared computer
      })}`,
    async exchange({ code, verifier, nonce }) {
      const res = await fetch(at.token, {
        method: "POST",
        headers: { "content-type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({
          grant_type: "authorization_code",
          code,
          code_verifier: verifier,
          client_id: cfg.clientId,
          client_secret: cfg.clientSecret,
          redirect_uri: cfg.redirectUri,
        }),
        signal: AbortSignal.timeout(10_000),
      });
      const json = (await res.json().catch(() => null)) as { id_token?: string; error?: string } | null;
      if (!res.ok || !json?.id_token) throw new Error(`token endpoint answered ${res.status} ${json?.error ?? ""}`);
      const { payload: p } = await jwtVerify(json.id_token, jwks, {
        issuer: [at.issuer, at.issuer.replace("https://", "")], // Google documents both
        audience: cfg.clientId,
        algorithms: ["RS256"],
        requiredClaims: ["sub", "exp"],
      });
      if (p.nonce !== nonce) throw new Error("nonce mismatch");
      if (typeof p.email !== "string" || !p.sub) throw new Error("no email in the id_token");
      const email = p.email.toLowerCase();
      // Google's own rule: for any other address, email_verified only says it was true when the account was made
      const authoritative = p.email_verified === true && (email.endsWith("@gmail.com") || typeof p.hd === "string");
      return { subject: p.sub, email, authoritative };
    },
  };
}
