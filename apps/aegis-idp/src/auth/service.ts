import { createHash, randomBytes } from "node:crypto";
import type { CredentialsService } from "../credentials";
import type { Db } from "../database";
import type { Metrics } from "../observability";
import type { UsersService } from "../users";

export const SID_COOKIE = "__Host-aegis_sid";
const sha = (s: string) => createHash("sha256").update(s).digest("hex");

export type ResolvedSession = { sid: string; userId: string; amr: string[]; authTime: Date };

/** Browser SSO sessions (cookie holds a random token; only its hash is stored). */
export class AuthService {
  constructor(
    private db: Db,
    private d: {
      users: UsersService;
      credentials: CredentialsService;
      metrics: Metrics;
      sessionTtl: number;
      /** true when this user may no longer sign in with a password alone (platform member who has a passkey) */
      passwordBlocked: (userId: string) => Promise<boolean>;
    },
  ) {}

  /** Returns a new session, or the reason there is none. Unknown email and wrong password give the same result;
   *  `mfa_required` is only returned after the password was verified. */
  async loginWithPassword(email: string, password: string) {
    const user = await this.d.users.byEmail(email);
    const okPw = await this.d.credentials.verifyPassword(user?.id ?? null, password);
    const result = !okPw
      ? "bad_credentials"
      : user!.status !== "ACTIVE"
        ? "suspended"
        : (await this.d.passwordBlocked(user!.id))
          ? "mfa_required"
          : "success";
    this.d.metrics.logins.inc({ method: "password", result });
    if (result !== "success") return { error: result === "mfa_required" ? ("mfa_required" as const) : ("bad_credentials" as const) };
    return { user: user!, ...(await this.createSession(user!.id, ["pwd"])) };
  }
  /** After a step-up: adds amr values, resets auth_time and rotates the cookie token (same session id, so `sid` claims stay valid). */
  async elevate(sid: string, amr: string[]) {
    const s = await this.db.session.findUniqueOrThrow({ where: { id: sid } });
    const token = randomBytes(32).toString("base64url");
    await this.db.session.update({
      where: { id: sid },
      data: { tokenHash: sha(token), amr: [...new Set([...s.amr, ...amr])], authTime: new Date() },
    });
    return { token, expiresAt: s.expiresAt };
  }
  async createSession(userId: string, amr: string[]) {
    const token = randomBytes(32).toString("base64url");
    const expiresAt = new Date(Date.now() + this.d.sessionTtl * 1000);
    await this.db.session.create({ data: { tokenHash: sha(token), userId, amr, expiresAt } });
    return { token, expiresAt };
  }
  async resolve(token: string | undefined): Promise<ResolvedSession | null> {
    if (!token) return null;
    const s = await this.db.session.findUnique({ where: { tokenHash: sha(token) } });
    if (!s || s.revokedAt || s.expiresAt <= new Date()) return null;
    const user = await this.d.users.byId(s.userId);
    if (user?.status !== "ACTIVE") return null;
    return { sid: s.id, userId: s.userId, amr: s.amr, authTime: s.authTime };
  }
  async revokeToken(token: string | undefined) {
    if (token) await this.db.session.updateMany({ where: { tokenHash: sha(token), revokedAt: null }, data: { revokedAt: new Date() } });
  }
  async revokeSession(sid: string) {
    await this.db.session.updateMany({ where: { id: sid, revokedAt: null }, data: { revokedAt: new Date() } });
  }
  async revokeUserSessions(userId: string) {
    await this.db.session.updateMany({ where: { userId, revokedAt: null }, data: { revokedAt: new Date() } });
  }
}
