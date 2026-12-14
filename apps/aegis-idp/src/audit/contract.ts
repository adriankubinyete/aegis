import type { FastifyRequest } from "fastify";
import type { AuditEvent } from "../database";

export type AuditInput = {
  action: string;
  actorId?: string | null;
  orgId?: string | null;
  targetType?: string;
  targetId?: string;
  /** never put secrets/tokens here */ metadata?: Record<string, unknown>;
  requestId?: string;
};

/** Business events, separate from application logs. */
export interface AuditService {
  record(e: AuditInput): Promise<void>;
  /** Fills actor and request id from the request. */
  recordFrom(req: FastifyRequest, e: Omit<AuditInput, "actorId" | "requestId">): Promise<void>;
  list(q: { orgId?: string; limit: number }): Promise<AuditEvent[]>;
}
