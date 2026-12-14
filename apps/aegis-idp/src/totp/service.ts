import { Secret, TOTP } from "otpauth";
import { renderSVG } from "uqr";
import { type Cache, cached } from "../common/cache";
import { AppError, conflict } from "../common/errors";
import { isUniqueViolation } from "../common/guards";
import type { Sealer } from "../common/seal";
import type { Db, Prisma, TotpCredential } from "../database";
import type { Metrics } from "../observability";
import type { TotpService, TotpSetup } from "./contract";

const PERIOD = 30; // seconds; SHA-1 and 6 digits (the defaults every authenticator app supports)
const MAX_FAILURES = 5;
const LOCK_MS = 15 * 60_000;
const PENDING_TTL_MS = 10 * 60_000;
const enabledKey = (userId: string) => `totp:enabled:${userId}`;
export const totpFailed = () => new AppError(400, "totp_failed", "The code is not valid");
const locked = () => new AppError(429, "totp_locked", "Too many wrong codes. Try again in 15 minutes");

export class PrismaTotpService implements TotpService {
  constructor(
    private db: Db,
    private d: { sealer: Sealer; issuer: string; metrics: Metrics; cache: Cache },
  ) {}

  enabled(userId: string) {
    const load = async () => (await this.db.totpCredential.count({ where: { userId, confirmedAt: { not: null } } })) > 0;
    return cached(this.d.cache, enabledKey(userId), load, { keepEmpty: true });
  }

  async setup(user: { id: string; email: string }, sessionId: string): Promise<TotpSetup> {
    const secret = new Secret({ size: 20 }); // 160 bits, RFC 4226 recommendation
    const data = { secretEnc: await this.d.sealer.seal(secret.base32), sessionId, createdAt: new Date(), lastStep: null, failures: 0 };
    // only a pending enrollment is replaced; an enrolled authenticator must be removed first
    const replaced = await this.db.totpCredential.updateMany({ where: { userId: user.id, confirmedAt: null }, data });
    if (replaced.count === 0)
      await this.db.totpCredential.create({ data: { userId: user.id, ...data } }).catch((e) => {
        throw isUniqueViolation(e) ? conflict("An authenticator app is already set up; remove it first") : e;
      });
    const uri = new TOTP({ issuer: this.d.issuer, label: user.email, secret, period: PERIOD }).toString();
    return { secret: secret.base32, uri, qrSvg: renderSVG(uri) };
  }

  async confirm(bind: { userId: string; sessionId: string }, code: string) {
    const t = await this.db.totpCredential.findUnique({ where: { userId: bind.userId } });
    const pending = t && !t.confirmedAt && t.sessionId === bind.sessionId && Date.now() - t.createdAt.getTime() < PENDING_TTL_MS;
    if (!pending) throw this.result("confirm", "no_enrollment", totpFailed());
    await this.accept(t, code, "confirm", { confirmedAt: null, sessionId: bind.sessionId }, { confirmedAt: new Date(), sessionId: null });
    await this.d.cache.del(enabledKey(bind.userId));
  }

  async verify(userId: string, code: string) {
    const t = await this.db.totpCredential.findUnique({ where: { userId } });
    if (!t?.confirmedAt) throw this.result("verify", "no_enrollment", totpFailed());
    await this.accept(t, code, "verify", { confirmedAt: { not: null } }, { lastUsedAt: new Date() });
  }

  async remove(userId: string) {
    await this.db.totpCredential.deleteMany({ where: { userId } });
    await this.d.cache.del(enabledKey(userId));
  }

  /** Validates the code (±1 step for clock drift) and moves `lastStep` forward atomically: a code is accepted once. */
  private async accept(
    t: TotpCredential,
    code: string,
    kind: "confirm" | "verify",
    where: Prisma.TotpCredentialWhereInput,
    data: Prisma.TotpCredentialUpdateManyMutationInput,
  ) {
    const now = Date.now();
    if (t.lockedUntil && t.lockedUntil.getTime() > now) throw this.result(kind, "locked", locked());
    const secret = Secret.fromBase32(await this.d.sealer.unseal(t.secretEnc));
    const delta = new TOTP({ secret, period: PERIOD }).validate({ token: code, timestamp: now, window: 1 });
    const step = delta === null ? null : Math.floor(now / 1000 / PERIOD) + delta;
    const ok =
      step !== null &&
      (
        await this.db.totpCredential.updateMany({
          where: { id: t.id, ...where, OR: [{ lastStep: null }, { lastStep: { lt: step } }] },
          data: { ...data, lastStep: step, failures: 0, lockedUntil: null },
        })
      ).count === 1;
    if (ok) return void this.d.metrics.totpChecks.inc({ kind, result: "success" });
    // wrong, replayed or concurrent code: count it; MAX_FAILURES in a row locks the authenticator for LOCK_MS
    const f = await this.db.totpCredential.update({ where: { id: t.id }, data: { failures: { increment: 1 } } });
    if (f.failures >= MAX_FAILURES)
      await this.db.totpCredential.update({ where: { id: t.id }, data: { failures: 0, lockedUntil: new Date(now + LOCK_MS) } });
    throw this.result(kind, step === null ? "bad_code" : "replay", totpFailed());
  }

  private result(kind: string, result: string, e: AppError) {
    this.d.metrics.totpChecks.inc({ kind, result });
    return e;
  }
}
