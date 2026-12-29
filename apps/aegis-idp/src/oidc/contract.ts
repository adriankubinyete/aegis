import type { JWK, JWTPayload } from "jose";
import type { Application } from "../database";
import type { Membership } from "../organizations";

export const SCOPES = ["openid", "profile", "email", "offline_access"] as const;

/** What a code or refresh-token family was issued for. */
export type Grant = { userId: string; orgId: string; sid: string; scope: string; amr: string[]; authTime: Date };
export type TokenBody = {
  access_token: string;
  token_type: "Bearer";
  expires_in: number;
  scope: string;
  id_token?: string;
  refresh_token?: string;
};
export type TokenResult = { body: TokenBody; orgId: string; userId: string };
export type Userinfo = {
  sub: string;
  org_id: string;
  org_slug: string;
  org_role: string;
  name?: string;
  picture?: string;
  email?: string;
  email_verified?: boolean;
};

/** The OpenID provider: codes, tokens, signing keys, discovery. */
export interface OidcService {
  readonly issuer: string;
  /** First boot: creates the signing key when there is none. */
  ensureSigningKey(): Promise<void>;
  rotateKey(): Promise<string>;
  /** Throws when there is no active signing key, or KEY_ENCRYPTION_KEY does not open it (readiness check). */
  hasActiveKey(): Promise<void>;
  /** when the key that signs now was made; null: none */
  activeKeySince(): Promise<Date | null>;
  jwks(): Promise<{ keys: JWK[] }>;
  discovery(): { issuer: string } & Record<string, unknown>;
  /** A second factor (level mfa) is required: the application or the organization requires it, the user belongs to the
   *  organization or access to Aegis, or the user has enrolled one (a password alone never signs in a user who has a factor). */
  mfaRequired(userId: string, app: Application, orgId: string): Promise<boolean>;
  /** The client, only when the redirect URI matches one registered exactly. */
  clientForAuthorize(clientId: string | undefined, redirectUri: string | undefined): Promise<Application | null>;
  /** Orgs the user may sign in to for this app: active membership + access to it (directly or by a group). */
  eligibleOrgs(userId: string, app: Application): Promise<Membership[]>;
  issueCode(i: Grant & { applicationId: string; redirectUri: string; nonce?: string; codeChallenge: string }): Promise<string>;
  authenticateClient(
    basic: { id: string; secret: string } | null,
    body: { client_id?: string; client_secret?: string },
  ): Promise<Application>;
  exchangeCode(app: Application, p: { code?: string; redirect_uri?: string; code_verifier?: string }): Promise<TokenResult>;
  refresh(app: Application, p: { refresh_token?: string }): Promise<TokenResult>;
  /** client_credentials: the application's own token, only for /v1. `unauthorized_client` unless provisioning is on. */
  clientCredentials(app: Application): Promise<TokenBody>;
  /** The application behind a /v1 token, read again on every call; null when the token or the application is not good (any more). */
  provisioningClient(token: string): Promise<Application | null>;
  verify(token: string, opts?: { typ?: string; ignoreExpiry?: boolean }): Promise<JWTPayload>;
  userinfo(token: string): Promise<Userinfo>;
  /** What tells an application that a session ended (OpenID Connect Back-Channel Logout 1.0). Lives two minutes. */
  logoutToken(clientId: string, sub: string, sid: string): Promise<string>;
  /** Revokes refresh-token families. Access tokens die by TTL. */
  revoke(w: { familyId?: string; userId?: string; orgId?: string; sid?: string; applicationId?: string }): Promise<void>;
  /** A member suspended or removed from one org. */
  revokeUserInOrg(userId: string, orgId: string): Promise<void>;
}
