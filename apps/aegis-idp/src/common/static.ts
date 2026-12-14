import { existsSync } from "node:fs";
import fastifyStatic from "@fastify/static";
import type { FastifyInstance } from "fastify";
import { fileURLToPath } from "node:url";

const dir = (rel: string) => fileURLToPath(new URL(rel, import.meta.url));

/** Serves the built admin console under /console/ (same origin as the IdP, so the session cookie just works) and shared browser assets under /static/. */
export async function registerStatic(app: FastifyInstance) {
  const assets = dir("../static");
  if (existsSync(assets)) await app.register(fastifyStatic, { root: assets, prefix: "/static/", decorateReply: false, maxAge: "1h" });
  const consoleDist = dir("../../../aegis-console/dist");
  if (existsSync(consoleDist)) {
    await app.register(fastifyStatic, { root: consoleDist, prefix: "/console/", decorateReply: true, maxAge: "5m", wildcard: false });
    // SPA fallback: hash routing means only /console/ itself is requested, but keep deep links working
    app.get("/console", { schema: { hide: true } }, (_req, reply) => reply.redirect("/console/", 301));
    app.get("/console/*", { schema: { hide: true } }, (_req, reply) => reply.sendFile("index.html"));
  }
}
