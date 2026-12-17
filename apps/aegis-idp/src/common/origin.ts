import type { FastifyRequest } from "fastify";

/** this machine or a private network */
export const PRIVATE_IP = /^(::1|127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|::ffff:(127|10|192\.168|172\.(1[6-9]|2\d|3[01]))\.|fc|fd)/;

/**
 * Trusts `hops` proxies in front (TRUST_PROXY). Fastify takes a plain number as "trust nobody", because it cannot tell
 * the proxy from someone who connects straight to the port: here the nearest one must be on a private network.
 */
export const trustHops = (hops: number) => (address: string, hop: number) => hop < hops && (hop > 0 || PRIVATE_IP.test(address));

/** Where a sign-in came from, for the audit. The user agent is whatever the client says: a hint, never a proof. */
export function originOf(req: FastifyRequest): { ip: string; userAgent?: string } {
  const userAgent = req.headers["user-agent"]?.trim().slice(0, 300);
  return { ip: req.ip, ...(userAgent ? { userAgent } : {}) };
}
