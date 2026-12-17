import type { AegisPermissionsService } from "../authorization";
import { activePerson, noApp, noFactor, usageWhere } from "../common/attention";
import type { Db } from "../database";
import { Prisma } from "../database/generated/client";
import type { AccessDay, OverviewService } from "./contract";

const DAY = 86_400_000;
const DAYS = 30;
/** days are the ones of the people who use it, not UTC: an evening sign-in stays on its day */
const TZ = "America/Sao_Paulo";

/** The last 30 days in TZ, oldest first, today included: "2026-12-16". */
export function lastDays(now: Date): string[] {
  const today = Date.parse(new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(now)); // that date, at 00:00 UTC
  return Array.from({ length: DAYS }, (_, i) => new Date(today - (DAYS - 1 - i) * DAY).toISOString().slice(0, 10));
}

/** Read-only counts over other modules' tables: nothing here is cached or written. */
export class PrismaOverviewService implements OverviewService {
  constructor(
    private db: Db,
    private aegisPerms: AegisPermissionsService,
  ) {}

  async read(userId: string, orgId: string | null) {
    const held = await this.aegisPerms.scope(userId, orgId);
    const when = <T>(perm: string, run: () => Promise<T>): Promise<T | null> => (held.has(perm) ? run() : Promise.resolve(null));
    const [members, users, noOrg, orgs, apps, invites, factors, withoutApp, access] = await Promise.all([
      orgId ? when("members:read", () => this.db.orgMember.count({ where: { orgId } })) : null,
      orgId ? null : when("users:read", () => this.db.user.count()),
      orgId ? null : when("users:read", () => this.db.user.count({ where: usageWhere("no_org") })),
      orgId ? null : when("members:read", () => this.db.organization.count()),
      orgId
        ? when("members:read", () => this.db.orgApplication.count({ where: { orgId } }))
        : when("catalog:read", () => this.db.application.count()),
      when("members:invite", () => this.invites(orgId)),
      when("members:manage", () => this.factors(orgId)),
      when("members:manage", () =>
        this.db.orgMember.count({ where: { ...(orgId ? { orgId } : {}), status: "ACTIVE", user: activePerson, ...noApp } }),
      ),
      when("audit:read", () => this.access(orgId)),
    ]);
    return { members, users, noOrg, orgs, apps, invites, factors, noApp: withoutApp, access };
  }

  private async invites(orgId: string | null) {
    const now = Date.now();
    const open = { ...(orgId ? { orgId } : {}), acceptedAt: null, revokedAt: null };
    const count = (expiresAt: { gt?: Date; lte?: Date }) => this.db.invitation.count({ where: { ...open, expiresAt } });
    const [pending, expired] = await Promise.all([
      count({ gt: new Date(now) }),
      count({ gt: new Date(now - DAYS * DAY), lte: new Date(now) }), // older ones are history, not something to do
    ]);
    return { pending, expired };
  }

  private async factors(orgId: string | null) {
    const who = { ...activePerson, ...(orgId ? { memberships: { some: { orgId, status: "ACTIVE" as const } } } : {}) };
    const [active, without] = await Promise.all([
      this.db.user.count({ where: who }),
      this.db.user.count({ where: { ...who, ...noFactor } }),
    ]);
    return { active, without };
  }

  /** Sign-ins to applications (`oidc.authorize` in the audit) per day, days with none included. */
  private async access(orgId: string | null) {
    const days = lastDays(new Date());
    const day = Prisma.sql`(("at" AT TIME ZONE 'UTC') AT TIME ZONE ${Prisma.raw(`'${TZ}'`)})::date`;
    // the plain condition on "at" is for the index; the one on the day is the exact cut
    const where = Prisma.sql`"action" = 'oidc.authorize'
      AND "at" >= (now() AT TIME ZONE 'UTC') - interval '32 days'
      AND ${day} >= ${days[0]}::date
      ${orgId ? Prisma.sql`AND "orgId" = ${orgId}::uuid` : Prisma.empty}`;
    const [rows, people] = await Promise.all([
      this.db.$queryRaw<AccessDay[]>`
        SELECT to_char(${day}, 'YYYY-MM-DD') AS day, count(*)::int AS count, count(DISTINCT "actorId")::int AS people
        FROM "AuditEvent" WHERE ${where} GROUP BY 1`,
      this.db.$queryRaw<{ n: number }[]>`SELECT count(DISTINCT "actorId")::int AS n FROM "AuditEvent" WHERE ${where}`,
    ]);
    const by = new Map(rows.map((r) => [r.day, r]));
    return {
      total: rows.reduce((n, r) => n + r.count, 0),
      people: people[0]?.n ?? 0,
      days: days.map((d) => by.get(d) ?? { day: d, count: 0, people: 0 }),
    };
  }
}
