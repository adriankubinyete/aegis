import type { FastifyRequest } from "fastify";

/** Where a sign-in came from, for the audit. The user agent is whatever the client says: a hint, never a proof. */
export function originOf(req: FastifyRequest): { ip: string; userAgent?: string } {
  const userAgent = req.headers["user-agent"]?.trim().slice(0, 300);
  return { ip: req.ip, ...(userAgent ? { userAgent } : {}) };
}
