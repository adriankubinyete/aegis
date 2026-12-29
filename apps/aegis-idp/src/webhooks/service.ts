import { createHmac, randomBytes } from "node:crypto";
import type { ApplicationsService } from "../applications";
import type { AuthorizationService } from "../authorization";
import { notFound, unprocessable } from "../common/errors";
import { isUniqueViolation } from "../common/guards";
import type { Sealer } from "../common/seal";
import type { Db } from "../database";
import type { Metrics } from "../observability";
import type { OrganizationsService } from "../organizations";
import type { UsersService } from "../users";
import type { Attempt, WebhooksService } from "./contract";
import { checkTarget } from "./target";

const S = 1000,
  MIN = 60 * S,
  H = 60 * MIN;
/** the wait after each failed try; after the last one the event is marked failed */
const RETRY = [5 * S, MIN, 5 * MIN, 30 * MIN, 2 * H, 5 * H, 10 * H, 24 * H];
const TIMEOUT = 10 * S;
const BATCH = 20;
const EVERY = 2 * S;
const OVERLAP = 24 * H;
const RECENT = 10;

type Row = {
  id: string;
  applicationId: string;
  type: string;
  orgId: string | null;
  userId: string | null;
  sid: string | null;
  messageId: string;
  attempts: number;
  createdAt: Date;
};
type Endpoint = { url: string; secret: string; previousSecret: string | null; previousUntil: Date | null };
const newSecret = () => `whsec_${randomBytes(24).toString("base64")}`;

const refusal = (stands: boolean) => (stands ? "not_authorized" : "inactive");

export class PrismaWebhooksService implements WebhooksService {
  private timer: ReturnType<typeof setInterval> | undefined;
  private running: Promise<void> | undefined;
  private cleanedAt = 0;
  constructor(
    private db: Db,
    private d: {
      apps: ApplicationsService;
      orgs: OrganizationsService;
      users: UsersService;
      authz: AuthorizationService;
      sealer: Sealer;
      logoutToken: (clientId: string, sub: string, sid: string) => Promise<string>;
      metrics: Metrics;
      production: boolean;
      warn: (msg: string, err: unknown) => void;
    },
  ) {}

  // ---- the endpoint
  private async endpoint(applicationId: string) {
    const e = await this.db.webhookEndpoint.findUnique({ where: { applicationId } });
    if (!e) throw notFound("Webhook");
    return e;
  }
  async overview() {
    const since = new Date(Date.now() - 24 * 3600_000);
    const waiting = { deliveredAt: null, failedAt: null };
    const [pending, oldest, groups] = await Promise.all([
      this.db.webhookDelivery.count({ where: waiting }),
      this.db.webhookDelivery.findFirst({ where: waiting, orderBy: { createdAt: "asc" }, select: { createdAt: true } }),
      this.db.webhookDelivery.groupBy({ by: ["applicationId"], where: { failedAt: { gte: since } }, _count: { _all: true } }),
    ]);
    const top = groups.sort((a, b) => b._count._all - a._count._all).slice(0, 5);
    const failing = await Promise.all(
      top.map(async (g) => {
        const last = await this.db.webhookDelivery.findFirst({
          where: { applicationId: g.applicationId, failedAt: { gte: since } },
          orderBy: { failedAt: "desc" },
          select: { lastError: true, application: { select: { name: true } } },
        });
        return {
          applicationId: g.applicationId,
          name: last?.application.name ?? "?",
          failed: g._count._all,
          lastError: last?.lastError ?? null,
        };
      }),
    );
    return { pending, oldestPendingAt: oldest?.createdAt ?? null, failed24h: groups.reduce((n, g) => n + g._count._all, 0), failing };
  }
  async status(applicationId: string) {
    await this.d.apps.mustGet(applicationId);
    const open = { applicationId, sid: null, deliveredAt: null };
    const [e, pending, failed, rows] = await Promise.all([
      this.db.webhookEndpoint.findUnique({ where: { applicationId }, select: { url: true } }),
      this.db.webhookDelivery.count({ where: { ...open, failedAt: null } }),
      this.db.webhookDelivery.count({ where: { ...open, failedAt: { not: null } } }),
      this.db.webhookDelivery.findMany({ where: { applicationId, sid: null }, orderBy: { createdAt: "desc" }, take: RECENT }),
    ]);
    return {
      url: e?.url ?? null,
      pending,
      failed,
      recent: rows.map((r) => ({
        id: r.id,
        type: r.type,
        state: r.deliveredAt ? ("sent" as const) : r.failedAt ? ("failed" as const) : ("waiting" as const),
        attempts: r.attempts,
        last_status: r.lastStatus,
        last_error: r.lastError,
        at: r.deliveredAt ?? r.failedAt ?? r.createdAt,
      })),
    };
  }
  async setUrl(applicationId: string, url: string) {
    await this.d.apps.mustGet(applicationId);
    const refused = await checkTarget(url, this.d.production);
    if (refused) throw unprocessable(refused);
    const found = await this.db.webhookEndpoint.updateMany({ where: { applicationId }, data: { url } });
    if (found.count) return { url, secret: null };
    const secret = newSecret();
    await this.db.webhookEndpoint.create({ data: { applicationId, url, secret: await this.d.sealer.seal(secret) } });
    return { url, secret };
  }
  async rotateSecret(applicationId: string) {
    const e = await this.endpoint(applicationId);
    const secret = newSecret();
    await this.db.webhookEndpoint.update({
      where: { applicationId },
      data: { secret: await this.d.sealer.seal(secret), previousSecret: e.secret, previousUntil: new Date(Date.now() + OVERLAP) },
    });
    return secret;
  }
  async remove(applicationId: string) {
    await this.db.$transaction([
      this.db.webhookEndpoint.deleteMany({ where: { applicationId } }),
      this.db.webhookDelivery.deleteMany({ where: { applicationId, sid: null } }),
    ]);
  }
  async test(applicationId: string) {
    const body = JSON.stringify({ type: "ping", timestamp: new Date().toISOString(), data: {} });
    return this.post(await this.endpoint(applicationId), `msg_${crypto.randomUUID()}`, body);
  }
  async retryFailed(applicationId: string) {
    await this.endpoint(applicationId);
    const failed = await this.db.webhookDelivery.findMany({ where: { applicationId, sid: null, failedAt: { not: null } } });
    await this.db.$transaction(async (tx) => {
      await tx.webhookDelivery.deleteMany({ where: { id: { in: failed.map((r) => r.id) } } });
      for (const r of failed) {
        await tx.$executeRaw`SELECT aegis_webhook(${applicationId}::uuid, ${r.type}, ${r.orgId}::uuid, ${r.userId}::uuid)`;
        // the sessions it is about are still those of back then
        await tx.webhookDelivery.updateMany({
          where: { applicationId, type: r.type, orgId: r.orgId, userId: r.userId, claimedAt: null, deliveredAt: null, failedAt: null },
          data: { createdAt: r.createdAt },
        });
      }
    });
    return failed.length;
  }
  async signedOut(userId: string) {
    await this.db.$executeRaw`
      SELECT aegis_webhook(x."applicationId", 'user.signed_out', NULL, ${userId}::uuid)
      FROM (SELECT DISTINCT a."applicationId" FROM "AppMember" a WHERE a."userId" = ${userId}::uuid) x`;
  }

  async sessionEnded(sid: string) {
    // a family is made at every sign-in, with or without a refresh token; a revoked one may still have a session in the app
    await this.db.$executeRaw`
      INSERT INTO "WebhookDelivery" ("applicationId", "type", "userId", "sid")
      SELECT DISTINCT f."applicationId", 'logout', f."userId", f."sid"
      FROM "RefreshFamily" f JOIN "Application" a ON a."id" = f."applicationId"
      WHERE f."sid" = ${sid}::uuid AND a."backchannelLogoutUri" IS NOT NULL
      ON CONFLICT DO NOTHING`;
  }

  // ---- sending
  /**
   * What is true now, not what changed: a late or repeated event cannot mislead. Without access, `reason` says which of
   * the two it is: `inactive` (the account, the membership or the org is suspended or gone) or `not_authorized` (all of
   * them stand; only the use of this application was taken away).
   */
  private async data(r: Row): Promise<Record<string, unknown>> {
    if (r.type === "user.deleted") return { user_id: r.userId };
    // in seconds, like auth_time: someone who signed in again since must stay in, however late this arrives
    if (r.type === "user.signed_out") return { user_id: r.userId, before: Math.floor(r.createdAt.getTime() / 1000) };
    const org = await this.d.orgs.getById(r.orgId!);
    const orgOpen = org?.status === "ACTIVE";
    if (r.type === "org.updated") {
      const link = await this.db.orgApplication.findUnique({
        where: { orgId_applicationId: { orgId: r.orgId!, applicationId: r.applicationId } },
      });
      const access = orgOpen && !!link && link.suspendedAt === null;
      return { org_id: r.orgId, name: org?.name ?? null, access, ...(access ? {} : { reason: refusal(orgOpen) }) };
    }
    const [user, m, app] = await Promise.all([
      this.d.users.byId(r.userId!),
      this.d.orgs.getMember(r.orgId!, r.userId!),
      this.d.apps.mustGet(r.applicationId),
    ]);
    const stands = orgOpen && user?.status === "ACTIVE" && m?.status === "ACTIVE";
    const claims = stands ? await this.d.authz.claimsFor(m.id, app) : null;
    const who = { org_id: r.orgId, user_id: r.userId };
    return claims ? { ...who, access: true, roles: claims.roles } : { ...who, access: false, reason: refusal(stands), roles: [] };
  }
  private async signatures(e: Endpoint, content: string) {
    const previous = e.previousSecret && e.previousUntil && e.previousUntil > new Date() ? [e.previousSecret] : [];
    const secrets = await Promise.all([e.secret, ...previous].map((s) => this.d.sealer.unseal(s)));
    const sign = (s: string) =>
      createHmac("sha256", Buffer.from(s.slice("whsec_".length), "base64"))
        .update(content)
        .digest("base64");
    return secrets.map((s) => `v1,${sign(s)}`).join(" ");
  }
  /** One webhook (Standard Webhooks headers). */
  private async post(e: Endpoint, id: string, body: string): Promise<Attempt> {
    const ts = String(Math.floor(Date.now() / 1000));
    const signature = await this.signatures(e, `${id}.${ts}.${body}`);
    const headers = { "webhook-id": id, "webhook-timestamp": ts, "webhook-signature": signature };
    return this.call(e.url, { "content-type": "application/json", ...headers }, body);
  }
  /** The token is signed at each try: it lives two minutes, and the tries go on for two days. */
  private async postLogout(uri: string, clientId: string, r: Row) {
    const body = new URLSearchParams({ logout_token: await this.d.logoutToken(clientId, r.userId!, r.sid!) });
    return this.call(uri, { "content-type": "application/x-www-form-urlencoded" }, body.toString());
  }
  /** One call. Redirects are not followed and the answer's body is not read. */
  private async call(url: string, headers: Record<string, string>, body: string): Promise<Attempt> {
    const refused = await checkTarget(url, this.d.production); // again: the name may point elsewhere now
    if (refused) return { ok: false, status: null, error: refused };
    try {
      const res = await fetch(url, {
        method: "POST",
        redirect: "manual",
        signal: AbortSignal.timeout(TIMEOUT),
        headers: { "user-agent": "Aegis-Webhooks", ...headers },
        body,
      });
      await res.body?.cancel();
      return { ok: res.ok, status: res.status, error: null };
    } catch (err) {
      return { ok: false, status: null, error: (err as Error).name === "TimeoutError" ? "timeout" : "connection failed" };
    }
  }
  /**
   * Takes what is due. Skips a person or org whose previous event is still on its way, so two never cross. A claim
   * older than a minute was a crash: it is taken again.
   */
  private claim() {
    return this.db.$queryRaw<Row[]>`
      UPDATE "WebhookDelivery" SET "claimedAt" = timezone('utc', now()), "attempts" = "attempts" + 1
      WHERE "id" IN (
        SELECT w."id" FROM "WebhookDelivery" w
        JOIN "Application" a ON a."id" = w."applicationId" AND a."status" = 'ACTIVE'
        WHERE w."deliveredAt" IS NULL AND w."failedAt" IS NULL AND w."nextAt" <= timezone('utc', now())
          AND (w."claimedAt" IS NULL OR w."claimedAt" < timezone('utc', now()) - interval '1 minute')
          AND NOT EXISTS (
            SELECT 1 FROM "WebhookDelivery" f
            WHERE f."id" <> w."id" AND f."applicationId" = w."applicationId" AND f."type" = w."type"
              AND f."orgId" IS NOT DISTINCT FROM w."orgId" AND f."userId" IS NOT DISTINCT FROM w."userId"
              AND f."deliveredAt" IS NULL AND f."failedAt" IS NULL AND f."claimedAt" >= timezone('utc', now()) - interval '1 minute')
        ORDER BY w."nextAt" LIMIT ${BATCH} FOR UPDATE OF w SKIP LOCKED)
      RETURNING "id", "applicationId", "type", "orgId", "userId", "sid", "messageId", "attempts", "createdAt"`;
  }
  /** null: the application does not listen any more */
  private async attempt(r: Row): Promise<Attempt | null> {
    if (r.sid) {
      const app = await this.d.apps.getById(r.applicationId);
      return app?.backchannelLogoutUri ? this.postLogout(app.backchannelLogoutUri, app.clientId, r) : null;
    }
    const e = await this.db.webhookEndpoint.findUnique({ where: { applicationId: r.applicationId } });
    if (!e) return null;
    const body = JSON.stringify({ type: r.type, timestamp: new Date().toISOString(), data: await this.data(r) });
    return this.post(e, `msg_${r.messageId}`, body);
  }
  private async send(r: Row) {
    const a = await this.attempt(r);
    if (!a) {
      await this.db.webhookDelivery.deleteMany({ where: { id: r.id } });
      return;
    }
    this.d.metrics.webhooks.inc({ result: a.ok ? "sent" : "failed" });
    const where = { id: r.id };
    const last = { lastStatus: a.status, lastError: a.error };
    const wait = RETRY[r.attempts - 1];
    if (a.ok || wait === undefined) {
      await this.db.webhookDelivery.updateMany({
        where,
        data: { ...last, ...(a.ok ? { deliveredAt: new Date() } : { failedAt: new Date() }) },
      });
      return;
    }
    try {
      await this.db.webhookDelivery.updateMany({ where, data: { ...last, claimedAt: null, nextAt: new Date(Date.now() + wait) } });
    } catch (err) {
      if (!isUniqueViolation(err)) throw err;
      await this.db.webhookDelivery.deleteMany({ where }); // something changed meanwhile: the newer event says it all
    }
  }
  async flush() {
    for (;;) {
      const rows = await this.claim();
      if (!rows.length) return;
      // one that breaks keeps its claim and is tried again in a minute
      await Promise.all(rows.map((r) => this.send(r).catch((err) => this.d.warn("webhook event failed", err))));
    }
  }
  private async clean() {
    if (Date.now() - this.cleanedAt < H) return;
    this.cleanedAt = Date.now();
    const before = (days: number) => new Date(Date.now() - days * 24 * H);
    await this.db.webhookDelivery.deleteMany({ where: { OR: [{ deliveredAt: { lt: before(7) } }, { failedAt: { lt: before(30) } }] } });
  }
  start() {
    this.timer ??= setInterval(() => {
      this.running ??= this.flush()
        .then(() => this.clean())
        .catch((err) => this.d.warn("webhook loop failed", err))
        .finally(() => {
          this.running = undefined;
        });
    }, EVERY);
  }
  async stop() {
    clearInterval(this.timer);
    this.timer = undefined;
    await this.running;
  }
}
