import type { FastifyRequest } from "fastify";
import { badRequest } from "../common/errors";
import { cursorOf } from "../common/paging";
import type { Db, Prisma } from "../database";
import type { AuditFilter, AuditInput, AuditService } from "./contract";

const encodeCursor = (e: { at: Date; id: string }) => Buffer.from(`${e.at.toISOString()}|${e.id}`).toString("base64url");
const decodeCursor = (s: string) => {
  const [at, id] = Buffer.from(s, "base64url").toString().split("|");
  const d = new Date(at ?? "");
  if (!id || Number.isNaN(d.getTime())) throw badRequest("Invalid cursor");
  return { at: d, id };
};

type AuditLog = Record<"info" | "warn", (o: object, msg: string) => void>;
/** The metadata that also goes to the log: fixed words, flags and where a sign-in came from. The rest has emails and names, and stays in the table. */
const LOGGED = ["reason", "method", "kind", "delivery", "emailed", "ip"] as const;

/** Business events (DB). The log gets one short line for each, so it tells what happened and not only which routes were called. */
export class PrismaAuditService implements AuditService {
  constructor(
    private db: Db,
    private log?: AuditLog,
  ) {}
  async record(e: AuditInput) {
    await this.db.auditEvent.create({
      data: {
        action: e.action,
        actorId: e.actorId ?? null,
        actorAppId: e.actorAppId ?? null,
        orgId: e.orgId ?? null,
        targetType: e.targetType,
        targetId: e.targetId,
        applicationId: e.applicationId ?? (e.targetType === "application" ? e.targetId : null) ?? null,
        metadata: (e.metadata ?? {}) as Prisma.InputJsonValue,
        requestId: e.requestId,
      },
    });
    const { action, requestId: reqId, actorId, actorAppId, orgId, targetType, targetId, metadata = {} } = e;
    const extra = Object.fromEntries(LOGGED.filter((k) => k in metadata).map((k) => [k, metadata[k]]));
    const ids = { actorId: actorId ?? undefined, actorAppId: actorAppId ?? undefined, orgId: orgId ?? undefined };
    this.log?.[action.endsWith("_failed") ? "warn" : "info"]({ ns: "audit", reqId, ...ids, targetType, targetId, ...extra }, action);
  }
  /** Fills actor and request id from the request. */
  recordFrom(req: FastifyRequest, e: Omit<AuditInput, "actorId" | "requestId">) {
    return this.record({ ...e, actorId: req.actor?.userId, requestId: req.id });
  }
  async perHour(actions: string[], hours: number) {
    const rows = await this.db.$queryRaw<{ hour: Date; action: string; count: bigint }[]>`
      SELECT date_trunc('hour', "at") AS hour, action, count(*) AS count FROM "AuditEvent"
      WHERE "at" >= now() - make_interval(hours => ${hours}::int) AND action = ANY(${actions}::text[])
      GROUP BY 1, 2`;
    return rows.map((r) => ({ hour: r.hour, action: r.action, count: Number(r.count) }));
  }
  async list(q: AuditFilter) {
    const cursor = cursorOf(q);
    const c = cursor ? decodeCursor(cursor) : null;
    const where = {
      orgId: q.orgId,
      applicationId: q.applicationId,
      actorId: q.actorId,
      action: q.action ? { startsWith: q.action } : undefined,
      at: q.from || q.to ? { gte: q.from, lte: q.to } : undefined,
      ...(q.subjectIds ? { OR: [{ actorId: { in: q.subjectIds } }, { targetId: { in: q.subjectIds } }] } : {}),
    };
    const [rows, total] = await Promise.all([
      this.db.auditEvent.findMany({
        // by cursor (keyset on at, id) it is stable while new events keep arriving; by offset it is a numbered page
        where: { AND: [where, ...(c ? [{ OR: [{ at: { lt: c.at } }, { at: c.at, id: { lt: c.id } }] }] : [])] },
        orderBy: [{ at: "desc" }, { id: "desc" }],
        skip: q.offset,
        take: q.limit + 1,
      }),
      this.db.auditEvent.count({ where }),
    ]);
    const page = rows.slice(0, q.limit);
    const last = page.at(-1);
    const appIds = [...new Set(page.flatMap((e) => (e.actorAppId ? [e.actorAppId] : [])))];
    const apps = appIds.length
      ? await this.db.application.findMany({ where: { id: { in: appIds } }, select: { id: true, name: true } })
      : [];
    const names = new Map(apps.map((a) => [a.id, a.name]));
    const items = page.map((e) => ({ ...e, actorAppName: (e.actorAppId && names.get(e.actorAppId)) || null }));
    return { items, nextCursor: rows.length > q.limit && last ? encodeCursor(last) : null, total };
  }
}
