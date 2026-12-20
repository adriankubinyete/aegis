// Three addresses, one server: who signs in (`auth`, the ISSUER), the API and the console. Without CONSOLE_URL and API_URL
// there is one address for everything, and nothing here acts.
import fastifyCors from "@fastify/cors";
import type { FastifyInstance } from "fastify";
import type { Env } from "../env";
import { notFound } from "./errors";

export type Site = "auth" | "api" | "console";
export type Sites = {
  split: boolean;
  /** origins; the same one three times when not split */
  auth: string;
  api: string;
  console: string;
  /** where the console is on its origin: "/" on its own address, else "/console/" */
  consoleBase: "/" | "/console/";
  /** helmet: what the console page may read from the other address, and who may show our pictures */
  csp: Record<string, string[]>;
  resources: "same-origin" | "same-site";
  /** which address a request came to. An unknown one (a probe by IP, an old domain) counts as `auth` */
  of(host: string | undefined): Site;
};

export function sitesOf(env: Pick<Env, "ISSUER" | "CONSOLE_URL" | "API_URL">): Sites {
  const auth = new URL(env.ISSUER).origin;
  if (!env.CONSOLE_URL || !env.API_URL)
    return { split: false, auth, api: auth, console: auth, consoleBase: "/console/", csp: {}, resources: "same-origin", of: () => "auth" };
  const api = new URL(env.API_URL);
  const web = new URL(env.CONSOLE_URL);
  const byHost: Record<string, Site> = { [api.host]: "api", [web.host]: "console" };
  return {
    split: true,
    auth,
    api: api.origin,
    console: web.origin,
    consoleBase: "/",
    csp: { "connect-src": ["'self'", api.origin], "img-src": ["'self'", "data:", api.origin] },
    resources: "same-site",
    of: (host) => byHost[host?.toLowerCase() ?? ""] ?? "auth",
  };
}

const under = (path: string, ...roots: string[]) => roots.some((r) => path === r || path.startsWith(`${r}/`));
/** the probes answer on every address: the container checks itself by IP */
const isProbe = (path: string) => under(path, "/healthz", "/readyz", "/metrics");
/** files of the built console, as opposed to its pages */
const isConsoleFile = (path: string) => under(path, "/console/assets") || /^\/console\/[^/]+\.\w+$/.test(path);

/** These set the sign-in cookie, or need the address the passkeys and Google know: only the sign-in pages call them. */
const SIGN_IN_ONLY = new Set(["/me/passkeys", "/me/passkeys/options", "/me/totp/setup", "/me/google", "/admin/session"]);
const onApi = (method: string, path: string) =>
  under(path, "/admin", "/me", "/v1", "/apps", "/orgs", "/users", "/docs") && !(method === "POST" && SIGN_IN_ONLY.has(path));
/** `/v1` stays for the applications that still use the old address; signing out is for the invitation page ("switch account") */
const onAuth = (method: string, path: string) => !under(path, "/admin", "/docs") || (method === "DELETE" && path === "/admin/session");

const pathOf = (url: string) => url.split("?")[0] ?? "/";
/** `/console/orgs?x=1` -> `/orgs?x=1` */
const strip = (url: string) => `/${url.slice("/console".length).replace(/^[/\\]+/, "")}`;

/** On its own address the console is at the root: its files and pages are still registered under /console/. */
export const rewriteFor = (sites: Sites) => (req: { url?: string; headers: { host?: string } }) => {
  const url = req.url ?? "/";
  const path = pathOf(url);
  if (sites.of(req.headers.host) !== "console" || under(path, "/console", "/static", "/favicon.ico") || isProbe(path)) return url;
  return `/console${url}`;
};

/** Each address answers only what belongs to it. Not a wall between them (it is one server): it keeps the API off the
 *  address people type passwords on, and passwords off the API. */
export async function registerSites(app: FastifyInstance, sites: Sites) {
  if (!sites.split) return;
  // with `done`, not async: under Bun, a request from `inject` goes on to the route after an async hook has answered it
  app.addHook("onRequest", (req, reply, done) => {
    const site = sites.of(req.headers.host);
    const asked = req.originalUrl;
    const path = pathOf(asked);
    if (isProbe(path)) return done();
    if (site !== "api" && under(path, "/console") && !(site === "console" && isConsoleFile(path))) {
      reply.redirect(`${sites.console}${strip(asked)}`, 302);
      return;
    }
    const preflight = req.method === "OPTIONS" && site === "api"; // answered by the CORS plugin
    const ok = site === "console" || preflight || (site === "api" ? onApi(req.method, path) : onAuth(req.method, path));
    done(ok ? undefined : notFound("Route"));
  });
  // only the console reads the API from a browser, with its cookie
  await app.register(fastifyCors, {
    delegator: (req, cb) =>
      cb(null, {
        origin: sites.of(req.headers.host) === "api" ? [sites.console] : false,
        credentials: true,
        methods: ["GET", "POST", "PUT", "PATCH", "DELETE"],
        allowedHeaders: ["content-type", "x-csrf-token"],
        maxAge: 600,
      }),
  });
}
