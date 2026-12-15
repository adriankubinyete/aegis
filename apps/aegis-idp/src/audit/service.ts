import type { FastifyRequest } from "fastify";
import { badRequest } from "../common/errors";
import type { Db, Prisma } from "../database";
import type { AuditFilter, AuditInput, AuditService } from "./contract";

const encodeCursor = (e: { at: Date; id: string }) => Buffer.from(`${e.at.toISOString()}|${e.id}`).toString("base64url");
const decodeCursor = (s: string) => {
  const [at, id] = Buffer.from(s, "base64url").toString().split("|");
  const d = new Date(at ?? "");
  if (!id || Number.isNaN(d.getTime())) throw badRequest("Invalid cursor");
  return { at: d, id };
};

/** Business events (DB). Separate from application logs. */
export class PrismaAuditService implements AuditService {
  constructor(private db: Db) {}
  async record(e: AuditInput) {
    await this.db.auditEvent.create({
      data: {
        action: e.action,
        actorId: e.actorId ?? null,
        orgId: e.orgId ?? null,
        targetType: e.targetType,
        targetId: e.targetId,
        applicationId: e.applicationId ?? (e.targetType === "application" ? e.targetId : null) ?? null,
        metadata: (e.metadata ?? {}) as Prisma.InputJsonValue,
        requestId: e.requestId,
      },
    });
  }
  /** Fills actor and request id from the request. */
  recordFrom(req: FastifyRequest, e: Omit<AuditInput, "actorId" | "requestId">) {
    return this.record({ ...e, actorId: req.actor?.userId, requestId: req.id });
  }
  async list(q: AuditFilter) {
    const c = q.cursor ? decodeCursor(q.cursor) : null;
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
        // keyset pagination on (at, id): stable while new events keep arriving
        where: { AND: [where, ...(c ? [{ OR: [{ at: { lt: c.at } }, { at: c.at, id: { lt: c.id } }] }] : [])] },
        orderBy: [{ at: "desc" }, { id: "desc" }],
        take: q.limit + 1,
      }),
      this.db.auditEvent.count({ where }),
    ]);
    const items = rows.slice(0, q.limit);
    const last = items.at(-1);
    return { items, nextCursor: rows.length > q.limit && last ? encodeCursor(last) : null, total };
  }
}
