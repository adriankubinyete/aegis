import type { FastifyRequest } from "fastify";
import type { Db, Prisma } from "../database";

export type AuditInput = {
  action: string;
  actorId?: string | null;
  orgId?: string | null;
  targetType?: string;
  targetId?: string;
  /** never put secrets/tokens here */ metadata?: Record<string, unknown>;
  requestId?: string;
};

/** Business events (DB). Separate from application logs. */
export class AuditService {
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
