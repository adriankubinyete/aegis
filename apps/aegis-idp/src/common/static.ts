import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import fastifyStatic from "@fastify/static";
import type { FastifyInstance } from "fastify";

const dir = (rel: string) => fileURLToPath(new URL(rel, import.meta.url));

/** Serves the built admin console under /console/ (same origin as the IdP, so the session cookie just works) and shared browser assets under /static/. */
export async function registerStatic(app: FastifyInstance) {
  const assets = dir("../static");
  if (existsSync(assets)) await app.register(fastifyStatic, { root: assets, prefix: "/static/", decorateReply: false, maxAge: 0 }); // revalidate (etag, 304): a changed script must not wait an hour in the browser
  // browsers ask for /favicon.ico at the root of any page (the API docs too)
  app.get("/favicon.ico", { schema: { hide: true } }, (_req, reply) => reply.redirect("/static/brand/favicon.ico", 301));
  // where a sign-in with no return_to ends (the console signs out to plain /login)
  app.get("/", { schema: { hide: true } }, (_req, reply) => reply.redirect("/console/", 302));
  const consoleDist = dir("../../../aegis-console/dist");
  if (existsSync(consoleDist)) {
    await app.register(fastifyStatic, { root: consoleDist, prefix: "/console/", decorateReply: true, maxAge: "5m", wildcard: false });
    // SPA fallback: hash routing means only /console/ itself is requested, but keep deep links working
    app.get("/console", { schema: { hide: true } }, (_req, reply) => reply.redirect("/console/", 301));
    app.get("/console/*", { schema: { hide: true } }, (_req, reply) => reply.sendFile("index.html"));
  }
}
