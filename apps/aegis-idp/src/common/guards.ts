import type { FastifyReply, FastifyRequest } from "fastify";
import { Prisma } from "../database/generated/client";

export type Hook = (req: FastifyRequest, reply: FastifyReply) => Promise<void>;
/** `session`: CSRF (unsafe methods) + authenticated + MFA gate (users with a second factor and members of an org that demands one need a
 *  session at level mfa or above, else 401 mfa_required).
 *  `account`: like session without the MFA gate; only for routes a restricted session needs (own session, step-up).
 *  `factors`: account + the session proved the strongest factor the user has; for adding or removing factors.
 *  `can`: session + an Aegis permission. */
export type Guards = {
  csrf: Hook;
  session: Hook[];
  account: Hook[];
  factors: Hook[];
  /** holds this Aegis permission in Aegis (`orgs:create`, `catalog:manage`...) */
  can: (permission: string) => Hook[];
  /** holds it in the org of `?orgId=` (its own data), or in Aegis without one */
  canInOrg: (permission: string) => Hook[];
};

export const isUniqueViolation = (e: unknown) => e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002";
