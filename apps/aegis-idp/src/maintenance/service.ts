import type { Db } from "../database";
import type { MaintenanceService, Purged } from "./contract";

const HOUR = 3_600_000;
/** kept after they stop being useful, to look into a problem */
const KEEP = 30 * 24 * HOUR;
/** rows per statement: short locks, also when the first purge finds months of them */
const BATCH = 1000;

/**
 * Table and condition of each kind, in order; $1 is the cut-off. Constants: nothing here comes from a request.
 * Tokens go before families: a sign-in kept alive loses its spent tokens, and a family goes only when ended, or old with
 * no token left (a new one has none for an instant) and no session: it says which applications to tell about a logout.
 */
const RULES: [keyof Purged, table: string, where: string][] = [
  ["sessions", "Session", `"expiresAt" < $1::timestamp OR "revokedAt" < $1::timestamp`],
  ["consoleCodes", "ConsoleSession", `"expiresAt" < $1::timestamp`],
  ["codes", "AuthCode", `"expiresAt" < $1::timestamp`],
  ["refreshTokens", "RefreshToken", `"expiresAt" < $1::timestamp`],
  [
    "refreshFamilies",
    "RefreshFamily",
    `"revokedAt" < $1::timestamp OR ("createdAt" < $1::timestamp AND NOT EXISTS (SELECT 1 FROM "RefreshToken" t WHERE t."familyId" = x."id") AND NOT EXISTS (SELECT 1 FROM "Session" s WHERE s."id" = x."sid"))`,
  ],
  ["passwordLinks", "OneTimeToken", `"expiresAt" < $1::timestamp`],
  ["invitationLinks", "InvitationLink", `"expiresAt" < $1::timestamp`],
  ["googleSignIns", "FederationFlow", `"expiresAt" < $1::timestamp`],
  ["loginAttempts", "LoginAttempt", `"at" < $1::timestamp`],
];

export class PrismaMaintenanceService implements MaintenanceService {
  private timer: ReturnType<typeof setInterval> | undefined;
  private running: Promise<void> | undefined;
  constructor(
    private db: Db,
    private log: { info(o: object, msg: string): void; warn(o: object, msg: string): void },
  ) {}

  async purge() {
    const cut = new Date(Date.now() - KEEP).toISOString().slice(0, -1); // UTC, like the columns, whatever the database's time zone
    const out = {} as Purged;
    for (const [kind, table, where] of RULES) {
      const sql = `DELETE FROM "${table}" WHERE ctid = ANY (ARRAY(SELECT x.ctid FROM "${table}" x WHERE ${where} LIMIT ${BATCH}))`;
      out[kind] = 0;
      for (let n = BATCH; n === BATCH; ) {
        n = await this.db.$executeRawUnsafe(sql, cut);
        out[kind] += n;
      }
    }
    return out;
  }
  private run() {
    this.running ??= this.purge()
      .then((rows) => {
        if (Object.values(rows).some(Boolean)) this.log.info({ ns: "maintenance", ...rows }, "expired rows deleted");
      })
      .catch((e) => this.log.warn({ ns: "maintenance", err: (e as Error).message }, "purge failed"))
      .finally(() => {
        this.running = undefined;
      });
  }
  start() {
    if (this.timer) return;
    this.run();
    this.timer = setInterval(() => this.run(), HOUR);
  }
  async stop() {
    clearInterval(this.timer);
    this.timer = undefined;
    await this.running;
  }
}
