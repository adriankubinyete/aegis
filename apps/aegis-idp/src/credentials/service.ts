import { createHash, randomBytes } from "node:crypto";
import { AppError, conflict, notFound } from "../common/errors";
import type { Db } from "../database";
import type { CredentialsService, LinkKind, PasswordLink } from "./contract";

// verified against when the user has no password, so response time doesn't reveal account existence
const DUMMY = await Bun.password.hash("aegis-dummy-password");
const sha = (s: string) => createHash("sha256").update(s).digest("hex");
const HOUR = 3600 * 1000;
const STAFF_TTL: Record<LinkKind, number> = { activate: 7 * 24 * HOUR, reset: 24 * HOUR };
const SELF_TTL = HOUR;
/** at most one self-service mail per person in this window: nobody can flood an inbox */
const SELF_EVERY = 5 * 60 * 1000;
const MAX_LIVE = 10;
const KINDS: LinkKind[] = ["activate", "reset"];
const gone = () => new AppError(410, "link_invalid", "Link is invalid, expired or already used");

/** Password credentials (argon2id via Bun.password). */
export class PrismaCredentialsService implements CredentialsService {
  constructor(private db: Db) {}

  async setPassword(userId: string, password: string) {
    const hash = await Bun.password.hash(password);
    await this.db.passwordCredential.upsert({ where: { userId }, create: { userId, hash }, update: { hash } });
  }
  /** userId null = unknown account: still burns an argon2 verify so timing doesn't reveal existence. */
  async verifyPassword(userId: string | null, password: string): Promise<boolean> {
    const c = userId ? await this.db.passwordCredential.findUnique({ where: { userId } }) : null;
    const ok = await Bun.password.verify(password, c?.hash ?? DUMMY);
    return !!c && ok;
  }
  async activated(userId: string) {
    return (await this.db.user.count({ where: { id: userId, OR: [{ password: { isNot: null } }, { federated: { some: {} } }] } })) > 0;
  }
  async hasPassword(userId: string) {
    return (await this.db.passwordCredential.count({ where: { userId } })) > 0;
  }

  async createLink(userId: string) {
    const user = await this.db.user.findUnique({ where: { id: userId } });
    if (!user) throw notFound("User");
    if (user.kind !== "HUMAN") throw conflict("A service account has no password");
    if (user.status !== "ACTIVE") throw conflict("The account is suspended");
    return (await this.issue(userId, false))!;
  }
  async createSelfLink(email: string) {
    const user = await this.db.user.findUnique({ where: { email: email.toLowerCase() } });
    if (user?.kind !== "HUMAN" || user.status !== "ACTIVE") return { skipped: "no_active_account" as const, userId: user?.id };
    const link = await this.issue(user.id, true);
    return link ? { ...link, userId: user.id, email: user.email } : { skipped: "asked_minutes_ago" as const, userId: user.id };
  }
  /** One more link for the person; past MAX_LIVE the oldest goes. The row lock makes the limits hold under parallel requests. */
  private async issue(userId: string, self: boolean): Promise<PasswordLink | null> {
    const token = `aegis_pwd_${randomBytes(32).toString("base64url")}`;
    return this.db.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT 1 FROM "User" WHERE "id" = ${userId}::uuid FOR UPDATE`;
      const now = Date.now();
      const links = await tx.oneTimeToken.findMany({ where: { userId, kind: { in: KINDS } }, orderBy: { createdAt: "desc" } });
      const asked = (l: (typeof links)[number]) => (l.meta as { self?: boolean }).self === true;
      if (self && links.some((l) => asked(l) && l.createdAt.getTime() > now - SELF_EVERY)) return null;
      const live = links.filter((l) => !l.usedAt && l.expiresAt.getTime() > now);
      await tx.oneTimeToken.deleteMany({ where: { id: { in: live.slice(MAX_LIVE - 1).map((l) => l.id) } } });
      const kind: LinkKind = (await tx.passwordCredential.count({ where: { userId } })) ? "reset" : "activate";
      const expiresAt = new Date(now + (self ? SELF_TTL : STAFF_TTL[kind]));
      const row = await tx.oneTimeToken.create({
        data: { kind, userId, tokenHash: sha(token), expiresAt, meta: { emailed: false, self } },
      });
      return { id: row.id, token, kind, expiresAt };
    });
  }
  async revokeLinks(userId: string) {
    await this.db.oneTimeToken.updateMany({ where: { userId, kind: { in: KINDS }, usedAt: null }, data: { usedAt: new Date() } });
  }
  async markEmailed(linkId: string) {
    const row = await this.db.oneTimeToken.findUnique({ where: { id: linkId } });
    if (row) await this.db.oneTimeToken.update({ where: { id: linkId }, data: { meta: { ...(row.meta as object), emailed: true } } });
  }

  private async live(token: string) {
    const link = await this.db.oneTimeToken.findUnique({ where: { tokenHash: sha(token) }, include: { user: true } });
    if (!link || !KINDS.includes(link.kind as LinkKind) || link.usedAt || link.expiresAt <= new Date()) throw gone();
    if (link.user.status !== "ACTIVE") throw gone();
    return link;
  }
  async previewLink(token: string) {
    const { user, kind } = await this.live(token);
    return { email: user.email, name: user.name, kind: kind as LinkKind };
  }
  async redeemLink(token: string, password: string, onFirstProof: (userId: string) => Promise<void>) {
    const link = await this.live(token); // before the costly hash: a made-up token costs one query
    const hash = await Bun.password.hash(password);
    const { userId } = link;
    await this.db.$transaction(async (tx) => {
      const now = new Date();
      // two different links of one person at the same time: the lock lets only the first through
      await tx.$queryRaw`SELECT 1 FROM "User" WHERE "id" = ${userId}::uuid FOR UPDATE`;
      const won = await tx.oneTimeToken.updateMany({ where: { id: link.id, usedAt: null, expiresAt: { gt: now } }, data: { usedAt: now } });
      if (won.count !== 1) throw gone();
      await tx.oneTimeToken.updateMany({ where: { userId, kind: { in: KINDS }, usedAt: null }, data: { usedAt: now } });
      await tx.passwordCredential.upsert({ where: { userId }, create: { userId, hash }, update: { hash } });
      if (!(link.meta as { emailed?: boolean }).emailed) return;
      const first = await tx.user.updateMany({ where: { id: userId, emailVerifiedAt: null }, data: { emailVerifiedAt: now } });
      if (first.count) await onFirstProof(userId);
    });
    return { userId, kind: link.kind as LinkKind };
  }
}
