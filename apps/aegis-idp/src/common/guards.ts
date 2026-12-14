import type { FastifyReply, FastifyRequest } from "fastify";
import { Prisma } from "../database/generated/client";

export type Hook = (req: FastifyRequest, reply: FastifyReply) => Promise<void>;
/** `session`: CSRF (unsafe methods) + authenticated + MFA gate (platform members need a passkey session, else 401 mfa_required).
 *  `account`: like session without the MFA gate; only for routes a restricted session needs (own session, passkey enrollment).
 *  `staff`: session + platform OWNER/ADMIN. */
export type Guards = { csrf: Hook; session: Hook[]; account: Hook[]; staff: Hook[] };

export const isUniqueViolation = (e: unknown) => e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002";
