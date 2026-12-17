import type { FastifyReply, FastifyRequest } from "fastify";
import { Prisma } from "../database/generated/client";

export type Hook = (req: FastifyRequest, reply: FastifyReply) => Promise<void>;
/** `session`: CSRF (unsafe methods) + authenticated + MFA gate (platform members and users with a second factor need a
 *  session at level mfa or above, else 401 mfa_required).
 *  `account`: like session without the MFA gate; only for routes a restricted session needs (own session, step-up).
 *  `factors`: account + the session proved the strongest factor the user has; for adding or removing factors.
 *  `staff`: session + platform OWNER/ADMIN. */
export type Guards = {
  csrf: Hook;
  session: Hook[];
  account: Hook[];
  factors: Hook[];
  /** holds this Aegis permission at platform scope (`orgs:create`, `catalog:manage`...) */
  can: (permission: string) => Hook[];
  /** holds it in the org of `?orgId=` (its own data), or at platform scope without one */
  canInOrg: (permission: string) => Hook[];
};

export const isUniqueViolation = (e: unknown) => e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002";
