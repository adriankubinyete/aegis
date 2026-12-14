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

export type AuditFilter = {
  orgId?: string;
  actorId?: string;
  /** prefix: `auth.` matches auth.login, auth.stepup... */
  action?: string;
  from?: Date;
  to?: Date;
  cursor?: string;
  limit: number;
};

/** Business events, separate from application logs. */
export interface AuditService {
  record(e: AuditInput): Promise<void>;
  /** Fills actor and request id from the request. */
  recordFrom(req: FastifyRequest, e: Omit<AuditInput, "actorId" | "requestId">): Promise<void>;
  /** Newest first. `cursor` is the previous page's `nextCursor` (null when there is no more). */
  list(q: AuditFilter): Promise<{ items: AuditEvent[]; nextCursor: string | null }>;
}
