import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import fastifyStatic from "@fastify/static";
import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";

const dir = (rel: string) => fileURLToPath(new URL(rel, import.meta.url));

/** Serves the built admin console under /console/ (same origin as the IdP, so the session cookie just works) and shared browser assets under /static/. */
export async function registerStatic(app: FastifyInstance, dev = false) {
  const assets = dir("../static");
  if (existsSync(assets)) await app.register(fastifyStatic, { root: assets, prefix: "/static/", decorateReply: false, maxAge: 0 }); // revalidate (etag, 304): a changed script must not wait an hour in the browser
  // browsers ask for /favicon.ico at the root of any page (the API docs too)
  app.get("/favicon.ico", { schema: { hide: true } }, (_req, reply) => reply.redirect("/static/brand/favicon.ico", 301));
  // Chrome, Edge and Brave ask for this on every page load while DevTools is open; there is nothing to tell them
  app.get("/.well-known/appspecific/com.chrome.devtools.json", { schema: { hide: true } }, (_req, reply) => reply.status(204).send());
  // where a sign-in with no return_to ends (the console signs out to plain /login)
  app.get("/", { schema: { hide: true } }, (_req, reply) => reply.redirect("/console/", 302));
  // in development the console is Vite's (bun dev): a dist/ from an older build would load blank against a newer API.
  // The session cookie is per host, not per port, so the sign-in carries over.
  if (dev) {
    const toVite = (req: FastifyRequest, reply: FastifyReply) => reply.redirect(`http://${req.hostname}:5173${req.url}`, 302);
    app.get("/console", { schema: { hide: true } }, toVite);
    app.get("/console/*", { schema: { hide: true } }, toVite);
    return;
  }
  const consoleDist = dir("../../../aegis-console/dist");
  if (existsSync(consoleDist)) {
    await app.register(fastifyStatic, { root: consoleDist, prefix: "/console/", decorateReply: true, maxAge: "5m", wildcard: false });
    // the plugin lists the files once, at start: this finds the scripts of a newer build, and a missing one is a 404
    // (the fallback below would answer it with index.html, and the page would stay blank)
    app.get<{ Params: { "*": string } }>("/console/assets/*", { schema: { hide: true } }, (req, reply) =>
      reply.sendFile(`assets/${req.params["*"]}`),
    );
    // SPA fallback: hash routing means only /console/ itself is requested, but keep deep links working
    app.get("/console", { schema: { hide: true } }, (_req, reply) => reply.redirect("/console/", 301));
    app.get("/console/*", { schema: { hide: true } }, (_req, reply) => reply.sendFile("index.html"));
  }
}
