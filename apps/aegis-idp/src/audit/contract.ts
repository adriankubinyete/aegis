import type { FastifyRequest } from "fastify";
import type { AuditEvent } from "../database";

export type AuditInput = {
  action: string;
  actorId?: string | null;
  orgId?: string | null;
  targetType?: string;
  targetId?: string;
  /** the application the event is about (filled from the target when the target is the app itself) */
  applicationId?: string | null;
  /** the application that acted, through /v1 (actorId is then the person it acted for, or null) */
  actorAppId?: string | null;
  /** never put secrets/tokens here */ metadata?: Record<string, unknown>;
  requestId?: string;
};

export type AuditFilter = {
  orgId?: string;
  /** one application's events (its own audit) */
  applicationId?: string;
  actorId?: string;
  /** events where any of these ids is the actor or the target (a person and their memberships) */
  subjectIds?: string[];
  /** prefix: `auth.` matches auth.login, auth.stepup... */
  action?: string;
  from?: Date;
  to?: Date;
  cursor?: string;
  /** rows to skip (numbered pages); with it, cursor is ignored */
  offset?: number;
  limit: number;
};

/** Business events, separate from application logs. */
export interface AuditService {
  record(e: AuditInput): Promise<void>;
  /** Fills actor and request id from the request. */
  recordFrom(req: FastifyRequest, e: Omit<AuditInput, "actorId" | "requestId">): Promise<void>;
  /** Newest first. `cursor` is the previous page's `nextCursor` (null when there is no more). */
  list(q: AuditFilter): Promise<{ items: (AuditEvent & { actorAppName: string | null })[]; nextCursor: string | null; total: number }>;
  /** how many of each action in each of the last `hours` hours (hours with none are left out) */
  perHour(actions: string[], hours: number): Promise<{ hour: Date; action: string; count: number }[]>;
}
