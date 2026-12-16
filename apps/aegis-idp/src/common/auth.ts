import "@fastify/cookie";
import "@fastify/view";
import "@fastify/csrf-protection";
import "@fastify/rate-limit";
import type { FastifyReply, FastifyRequest } from "fastify";
import { forbidden, unauthorized } from "./errors";

export type Actor = { userId: string; sid: string; amr: string[]; orgId?: string };

declare module "fastify" {
  interface FastifyReply {
    /** data every page rendered by this reply gets (@fastify/view) */
    locals?: object;
  }
  interface FastifyRequest {
    actor: Actor | null;
    /** org id the request acted on, for the access log */
    logOrgId?: string;
    /** actor id for requests that have no session actor (OAuth endpoints) */
    logActorId?: string;
    /** why the request failed, for the access log: a code, plus a fixed text or field paths. Never what the user typed. */
    logError?: { error: string; reason?: string };
  }
}

/** Builds the `requireAuth` preHandler from a resolver (session lookup lives in the auth module). */
export function makeRequireAuth(resolve: (req: FastifyRequest) => Promise<Actor | null>) {
  return async (req: FastifyRequest) => {
    const actor = await resolve(req);
    if (!actor) throw unauthorized();
    req.actor = actor;
  };
}

/** Builds a preHandler that requires `check(actor)` to hold; `onDeny` feeds the denied-authorization metric. */
export function makeRequirePermission(onDeny: (name: string) => void) {
  return (name: string, check: (actor: Actor, req: FastifyRequest) => Promise<boolean>) =>
    async (req: FastifyRequest, _reply: FastifyReply) => {
      if (!req.actor) throw unauthorized();
      if (!(await check(req.actor, req))) {
        onDeny(name);
        throw forbidden();
      }
    };
}

export const actorOf = (req: FastifyRequest): Actor => {
  if (!req.actor) throw unauthorized();
  return req.actor;
};
