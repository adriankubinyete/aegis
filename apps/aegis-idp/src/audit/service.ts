import type { FastifyRequest } from "fastify";
import type { Db, Prisma } from "../database";
import type { AuditInput, AuditService } from "./contract";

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
        metadata: (e.metadata ?? {}) as Prisma.InputJsonValue,
        requestId: e.requestId,
      },
    });
  }
  /** Fills actor and request id from the request. */
  recordFrom(req: FastifyRequest, e: Omit<AuditInput, "actorId" | "requestId">) {
    return this.record({ ...e, actorId: req.actor?.userId, requestId: req.id });
  }
  list(q: { orgId?: string; limit: number }) {
    return this.db.auditEvent.findMany({ where: { orgId: q.orgId }, orderBy: { at: "desc" }, take: q.limit });
  }
}
