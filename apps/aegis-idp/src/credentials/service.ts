import type { Db } from "../database";
import type { CredentialsService } from "./contract";

// verified against when the user has no password, so response time doesn't reveal account existence
const DUMMY = await Bun.password.hash("aegis-dummy-password");

/** Password credentials (argon2id via Bun.password). Passkeys/Google land here in later phases. */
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
}
