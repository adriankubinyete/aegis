import type { User } from "../database";

export const SID_COOKIE = "__Host-aegis_sid";

export type ResolvedSession = { sid: string; userId: string; amr: string[]; authTime: Date };
export type SessionToken = { token: string; expiresAt: Date };
export type PasswordLogin = { error: "bad_credentials" | "mfa_required" } | ({ error?: undefined; user: User } & SessionToken);

/** Browser SSO sessions (the cookie holds a random token; only its hash is stored). */
export interface AuthService {
  /** Unknown email and wrong password give the same result; `mfa_required` only after the password was verified. */
  loginWithPassword(email: string, password: string): Promise<PasswordLogin>;
  /** After a step-up: adds amr values, resets auth_time and rotates the cookie token (same session id). */
  elevate(sid: string, amr: string[]): Promise<SessionToken>;
  createSession(userId: string, amr: string[]): Promise<SessionToken>;
  resolve(token: string | undefined): Promise<ResolvedSession | null>;
  revokeToken(token: string | undefined): Promise<void>;
  revokeSession(sid: string): Promise<void>;
  revokeUserSessions(userId: string): Promise<void>;
}
