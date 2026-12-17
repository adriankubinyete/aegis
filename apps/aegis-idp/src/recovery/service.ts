import { createHash, randomInt } from "node:crypto";
import { type Cache, cached } from "../common/cache";
import { AppError } from "../common/errors";
import type { Db } from "../database";
import type { Metrics } from "../observability";
import type { RecoveryCodesService } from "./contract";

const COUNT = 10;
const leftKey = (userId: string) => `recovery:left:${userId}`;
export const recoveryFailed = () => new AppError(400, "recovery_failed", "The recovery code is not valid or was already used");
/** Crockford base32: no I, L, O, U, so no two characters look alike. */
const ALPHABET = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";
/** `K7QM-2XH9-PDA4`: 12 characters x 5 bits = 60 random bits, so a plain SHA-256 is enough (no password-style hashing needed). */
const newCode = () =>
  Array.from({ length: 12 }, () => ALPHABET[randomInt(32)])
    .join("")
    .replace(/(.{4})(?!$)/g, "$1-");
/**
 * Accepts any case, spaces and dashes, and reads O as 0 and I / L as 1.
 * Lower case on purpose: codes from the old hex format (`3f9a-0c1e-b27d-84e0`) still hash the same.
 */
const normalize = (code: string) => code.toUpperCase().replace(/[\s-]/g, "").replace(/O/g, "0").replace(/[IL]/g, "1").toLowerCase();
const hash = (code: string) => createHash("sha256").update(normalize(code)).digest("hex");

export class PrismaRecoveryCodesService implements RecoveryCodesService {
  constructor(
    private db: Db,
    private d: { metrics: Metrics; cache: Cache },
  ) {}

  remaining(userId: string) {
    return cached(this.d.cache, leftKey(userId), () => this.db.recoveryCode.count({ where: { userId, usedAt: null } }));
  }

  async generate(userId: string) {
    const codes = Array.from({ length: COUNT }, newCode);
    await this.db.$transaction([
      this.db.recoveryCode.deleteMany({ where: { userId } }),
      this.db.recoveryCode.createMany({ data: codes.map((c) => ({ userId, codeHash: hash(c) })) }),
    ]);
    await this.d.cache.del(leftKey(userId));
    return codes;
  }

  async use(userId: string, code: string) {
    // atomic single use: only one request can flip usedAt
    const r = await this.db.recoveryCode.updateMany({
      where: { userId, codeHash: hash(code), usedAt: null },
      data: { usedAt: new Date() },
    });
    this.d.metrics.recoveryCodes.inc({ result: r.count === 1 ? "success" : "failure" });
    if (r.count !== 1) throw recoveryFailed();
    await this.d.cache.del(leftKey(userId));
  }

  async removeAll(userId: string) {
    await this.db.recoveryCode.deleteMany({ where: { userId } });
    await this.d.cache.del(leftKey(userId));
  }
}
