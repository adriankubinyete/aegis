import { createHash } from "node:crypto";
import type { Db } from "../database";

/** wrong passwords before the waits start; then 1 s, 2 s, 4 s... up to 5 minutes. A day without one starts over. */
const FREE = 10;
const MAX_WAIT_S = 300;

/**
 * Wrong passwords per typed email, whatever address they come from (the rate limit is per IP). Emails with no account
 * count the same, so a wait says nothing about who exists. Only a hash of the email is kept.
 */
export class LoginThrottle {
  constructor(private db: Db) {}
  private key = (email: string) => createHash("sha256").update(email.toLowerCase()).digest("hex");

  /** Counts the try before the password is checked, so parallel ones cannot slip through. false: still waiting. */
  async take(email: string) {
    const rows = await this.db.$queryRaw<{ failures: number }[]>`
      INSERT INTO "LoginAttempt" AS l ("key", "failures", "until", "at")
      VALUES (${this.key(email)}, 1, timezone('utc', now()), timezone('utc', now()))
      ON CONFLICT ("key") DO UPDATE SET
        "failures" = CASE WHEN l."at" < timezone('utc', now()) - interval '1 day' THEN 1 ELSE l."failures" + 1 END,
        "until" = timezone('utc', now()) + CASE
          WHEN l."at" < timezone('utc', now()) - interval '1 day' OR l."failures" + 1 < ${FREE}::int THEN interval '0'
          ELSE make_interval(secs => least(power(2, least(l."failures" + 1 - ${FREE}::int, 20)), ${MAX_WAIT_S}::int)) END,
        "at" = timezone('utc', now())
      WHERE l."until" <= timezone('utc', now())
      RETURNING l."failures"`;
    return rows.length > 0;
  }
  async clear(email: string) {
    await this.db.loginAttempt.deleteMany({ where: { key: this.key(email) } });
  }
}
