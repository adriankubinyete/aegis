import { createHash, randomBytes } from "node:crypto";
import { type Cache, cached } from "../common/cache";
import { AppError } from "../common/errors";
import type { Db } from "../database";
import type { Metrics } from "../observability";
import type { RecoveryCodesService } from "./contract";

const COUNT = 10;
const leftKey = (userId: string) => `recovery:left:${userId}`;
export const recoveryFailed = () => new AppError(400, "recovery_failed", "The recovery code is not valid or was already used");
/** `xxxx-xxxx-xxxx-xxxx` hex: 64 random bits, so a plain SHA-256 is enough (no password-style hashing needed). */
const newCode = () =>
  randomBytes(8)
    .toString("hex")
    .replace(/(.{4})(?!$)/g, "$1-");
/** Accepts any case, spaces and dashes. */
const hash = (code: string) => createHash("sha256").update(code.toLowerCase().replace(/[\s-]/g, "")).digest("hex");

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
