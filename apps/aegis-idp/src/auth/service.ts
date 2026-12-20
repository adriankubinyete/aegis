import { createHash, randomBytes } from "node:crypto";
import { AMR } from "../common/acr";
import type { KnownBrowser } from "../common/known-browser";
import type { CredentialsService } from "../credentials";
import type { Db } from "../database";
import type { Metrics } from "../observability";
import type { UsersService } from "../users";
import type { AuthService, ResolvedSession } from "./contract";
import { LoginThrottle } from "./throttle";

type Row = { id: string; userId: string; amr: string[]; authTime: Date; revokedAt: Date | null; expiresAt: Date };
/** the trip from the sign-in page back to the console */
const CODE_MS = 60_000;
const sha = (s: string) => createHash("sha256").update(s).digest("hex");

/** Browser SSO sessions (cookie holds a random token; only its hash is stored). */
export class PrismaAuthService implements AuthService {
  private throttle: LoginThrottle;
  constructor(
    private db: Db,
    private d: {
      users: UsersService;
      credentials: CredentialsService;
      metrics: Metrics;
      sessionTtl: number;
      known: KnownBrowser;
    },
  ) {
    this.throttle = new LoginThrottle(db);
  }

  /** Returns a new password session (amr `pwd`), or the reason there is none. Unknown email, wrong password and a
   *  suspended account give the same result. A user with a second factor must still step up before the session is useful. */
  async loginWithPassword(email: string, password: string, browser: { current?: string; known?: string } = {}) {
    const user = await this.d.users.byEmail(email);
    const known = !!user && this.d.known.is(browser.known, user.id);
    if (!known && !(await this.throttle.take(email))) {
      this.d.metrics.logins.inc({ method: "password", result: "wait" });
      return { error: "wait" as const, userId: user?.id };
    }
    const okPw = await this.d.credentials.verifyPassword(user?.id ?? null, password);
    const result = !okPw ? "bad_credentials" : user!.status !== "ACTIVE" ? "suspended" : "success";
    this.d.metrics.logins.inc({ method: "password", result });
    if (result !== "success") return { error: "bad_credentials" as const, userId: user?.id };
    await this.throttle.clear(email);
    const session = await this.createSession(user!.id, [...AMR.password], browser.current);
    return { user: user!, known: this.d.known.issue(user!.id), ...session };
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
  async createSession(userId: string, amr: string[], current?: string) {
    const token = randomBytes(32).toString("base64url");
    const expiresAt = new Date(Date.now() + this.d.sessionTtl * 1000);
    await this.d.users.markSeen(userId);
    const before = await this.resolve(current);
    if (before?.userId === userId) {
      // amr is what was proved now, not before: a second factor is asked again when it is required
      await this.db.session.update({ where: { id: before.sid }, data: { tokenHash: sha(token), amr, authTime: new Date(), expiresAt } });
      return { token, expiresAt };
    }
    await this.revokeToken(current); // the cookie is replaced: someone else's session must not live on
    await this.db.session.create({ data: { tokenHash: sha(token), userId, amr, expiresAt } });
    return { token, expiresAt };
  }
  async resolve(token: string | undefined): Promise<ResolvedSession | null> {
    if (!token) return null;
    return this.live(await this.db.session.findUnique({ where: { tokenHash: sha(token) } }));
  }
  private async live(s: Row | null): Promise<ResolvedSession | null> {
    if (!s || s.revokedAt || s.expiresAt <= new Date()) return null;
    const user = await this.d.users.byId(s.userId);
    if (user?.status !== "ACTIVE") return null;
    return { sid: s.id, userId: s.userId, amr: s.amr, authTime: s.authTime };
  }
  async grantConsole(sid: string, challenge: string) {
    const code = randomBytes(32).toString("base64url");
    const expiresAt = new Date(Date.now() + CODE_MS);
    await this.db.consoleSession.create({ data: { sessionId: sid, tokenHash: sha(code), challenge, expiresAt } });
    return code;
  }
  async openConsole(code: string, verifier: string) {
    const c = await this.db.consoleSession.findUnique({ where: { tokenHash: sha(code) }, include: { session: true } });
    if (!c?.challenge || !c.expiresAt) return null;
    const proved = createHash("sha256").update(verifier).digest("base64url") === c.challenge;
    const session = proved && c.expiresAt > new Date() ? await this.live(c.session) : null;
    if (!session) {
      await this.db.consoleSession.deleteMany({ where: { id: c.id, tokenHash: c.tokenHash } }); // one try
      return null;
    }
    const token = randomBytes(32).toString("base64url");
    // the hash in the condition: of two at once, one wins
    const { count } = await this.db.consoleSession.updateMany({
      where: { id: c.id, tokenHash: c.tokenHash },
      data: { tokenHash: sha(token), challenge: null, expiresAt: null },
    });
    return count === 1 ? { ...session, token, expiresAt: c.session.expiresAt } : null;
  }
  async resolveConsole(token: string | undefined) {
    if (!token) return null;
    const c = await this.db.consoleSession.findUnique({ where: { tokenHash: sha(token) }, include: { session: true } });
    return c && !c.challenge ? this.live(c.session) : null;
  }
  async isLive(sid: string) {
    return (await this.db.session.count({ where: { id: sid, revokedAt: null, expiresAt: { gt: new Date() } } })) > 0;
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
