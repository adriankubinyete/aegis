import type { User } from "../database";

export const SID_COOKIE = "__Host-aegis_sid";

export type ResolvedSession = { sid: string; userId: string; amr: string[]; authTime: Date };
export type SessionToken = { token: string; expiresAt: Date };
/** `wait`: too many wrong passwords for this email, nothing was checked. `userId`: the account tried, for the audit only. */
export type PasswordLogin =
  { error: "bad_credentials" | "wait"; userId?: string } | ({ error?: undefined; user: User; known: string } & SessionToken);

/** Browser SSO sessions (the cookie holds a random token; only its hash is stored). */
export interface AuthService {
  /** A password session (amr `pwd`). Unknown email, wrong password and a suspended account give the same result. */
  loginWithPassword(
    email: string,
    password: string,
    /** cookies: the session it replaces, and the mark of a browser where this person signed in before */
    browser?: { current?: string; known?: string },
  ): Promise<PasswordLogin>;
  /** After a step-up: adds amr values, resets auth_time and rotates the cookie token (same session id). */
  elevate(sid: string, amr: string[]): Promise<SessionToken>;
  /** `current` is the cookie it replaces. The same person keeps the session (`sid`), so signing out still reaches every application. */
  createSession(userId: string, amr: string[], current?: string): Promise<SessionToken>;
  resolve(token: string | undefined): Promise<ResolvedSession | null>;
  /** the session was not ended and has not expired */
  isLive(sid: string): Promise<boolean>;
  revokeToken(token: string | undefined): Promise<void>;
  revokeSession(sid: string): Promise<void>;
  revokeUserSessions(userId: string): Promise<void>;
}
