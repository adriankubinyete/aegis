import { fileURLToPath } from "node:url";
import cookie from "@fastify/cookie";
import csrf from "@fastify/csrf-protection";
import formbody from "@fastify/formbody";
import helmet from "@fastify/helmet";
import rateLimit from "@fastify/rate-limit";
import view from "@fastify/view";
import { Eta } from "eta";
import Fastify, { LogController } from "fastify";
import { serializerCompiler, validatorCompiler, type ZodTypeProvider } from "fastify-type-provider-zod";
import { ApplicationsService, applicationsPlugin } from "./applications";
import { AuditService, auditPlugin } from "./audit";
import { AuthService, authPlugin, SID_COOKIE } from "./auth";
import { AuthorizationService, authorizationPlugin, PolicyService } from "./authorization";
import { makeRequireAuth, makeRequirePermission } from "./common/auth";
import { registerDocs } from "./common/docs";
import { installErrorHandler, mfaRequired } from "./common/errors";
import type { Guards, Hook } from "./common/guards";
import { genReqId } from "./common/request-id";
import { registerStatic } from "./common/static";
import { CredentialsService } from "./credentials";
import { createDb } from "./database";
import type { Env } from "./env";
import { InvitationsService, invitationsPlugin } from "./invitations";
import { managementPlugin } from "./management";
import { countMigrationsOnDisk, createMetrics, observabilityPlugin } from "./observability";
import { OidcService, oidcPlugin } from "./oidc";
import { OrganizationsService, organizationsPlugin } from "./organizations";
import { PasskeysService, passkeysPlugin } from "./passkeys";
import { UsersService, usersPlugin } from "./users";

const REDACT = [
  "req.headers.authorization",
  "req.headers.cookie",
  'res.headers["set-cookie"]',
  "*.password",
  "*.token",
  "*.access_token",
  "*.refresh_token",
  "*.id_token",
  "*.code",
  "*.code_verifier",
  "*.client_secret",
  "*.api_key",
  "*.authorization",
  "*.cookie",
];

/** Composition root: plain constructor injection, no container. */
export async function buildApp(env: Env, opts: { logStream?: { write(line: string): void } } = {}) {
  const metrics = createMetrics();
  const { db, pool, close } = createDb(env.DATABASE_URL, {
    onQuery: (model, operation, s) => metrics.dbDuration.observe({ model, operation }, s),
  });
  metrics.watchPool(pool);

  // ---- services
  const policy = new PolicyService((rule) => metrics.authzDenied.inc({ rule }));
  const users = new UsersService(db);
  const credentials = new CredentialsService(db);
  const audit = new AuditService(db);
  const apps = new ApplicationsService(db);
  const orgs = new OrganizationsService(db, policy);
  const authz = new AuthorizationService(db, { orgs, apps, policy });
  const issuer = new URL(env.ISSUER);
  const passkeys = new PasskeysService(db, {
    metrics,
    rpId: env.WEBAUTHN_RP_ID || issuer.hostname,
    origins: env.WEBAUTHN_ORIGINS
      ? env.WEBAUTHN_ORIGINS.split(",")
          .map((o) => o.trim())
          .filter(Boolean)
      : [issuer.origin],
  });
  const auth = new AuthService(db, {
    users,
    credentials,
    metrics,
    sessionTtl: env.SESSION_TTL,
    passwordBlocked: async (userId) => (await orgs.isPlatformMember(userId)) && (await passkeys.count(userId)) > 0,
  });
  const oidc = new OidcService(db, { env, users, orgs, apps, authz, auth, metrics });
  const invitations = new InvitationsService(db, { orgs, authz, users, credentials, policy });
  const services = { db, users, credentials, audit, apps, orgs, authz, auth, oidc, invitations, policy, metrics, passkeys };

  const app = Fastify({
    logger: {
      level: env.LOG_LEVEL,
      redact: { paths: REDACT, censor: "[redacted]" },
      ...(opts.logStream ? { stream: opts.logStream } : {}),
    },
    genReqId,
    logController: new LogController({ disableRequestLogging: true }), // we write one access line ourselves
    trustProxy: (env.TRUST_PROXY > 0 ? env.TRUST_PROXY : false) as boolean, // Fastify accepts a hop count; its typings only list boolean
  }).withTypeProvider<ZodTypeProvider>();
  app.setValidatorCompiler(validatorCompiler);
  app.setSerializerCompiler(serializerCompiler);
  installErrorHandler(app);

  await registerDocs(app);
  await app.register(helmet, {
    contentSecurityPolicy: {
      directives: {
        "form-action": null as never,
        "style-src": ["'self'", "'unsafe-inline'"],
        "upgrade-insecure-requests": env.NODE_ENV === "production" ? [] : null,
      },
    },
  });
  await app.register(cookie);
  await app.register(formbody);
  await app.register(csrf, {
    cookieKey: "__Host-aegis_csrf",
    cookieOpts: { path: "/", secure: true, httpOnly: true, sameSite: "strict" },
    getToken: (req) => (req.headers["x-csrf-token"] as string | undefined) ?? (req.body as { _csrf?: string } | undefined)?._csrf,
  });
  await registerStatic(app);
  await app.register(rateLimit, {
    global: false,
    onExceeded: (req) => metrics.rateLimitHits.inc({ route: req.routeOptions?.url ?? "unmatched" }),
  });
  const viewsDir = fileURLToPath(new URL("./views", import.meta.url));
  await app.register(view, { engine: { eta: new Eta({ views: viewsDir }) }, root: viewsDir });

  await app.register(
    observabilityPlugin({
      metrics,
      metricsToken: env.METRICS_TOKEN,
      checks: [
        { name: "database", run: () => db.$queryRaw`SELECT 1` },
        {
          name: "migrations",
          run: async () => {
            const r = await db.$queryRaw<
              { applied: bigint; pending: bigint }[]
            >`SELECT count(*) FILTER (WHERE finished_at IS NOT NULL AND rolled_back_at IS NULL) AS applied, count(*) FILTER (WHERE finished_at IS NULL AND rolled_back_at IS NULL) AS pending FROM _prisma_migrations`;
            const { applied, pending } = r[0]!;
            if (pending > 0n || Number(applied) !== countMigrationsOnDisk())
              throw new Error(`migrations not up to date (applied ${applied}, expected ${countMigrationsOnDisk()})`);
          },
        },
        { name: "signing_key", run: () => oidc.hasActiveKey() },
      ],
    }),
  );

  // ---- guards
  const requireAuth = makeRequireAuth(async (req) => {
    const s = await auth.resolve(req.cookies[SID_COOKIE]);
    return s ? { userId: s.userId, sid: s.sid, amr: s.amr } : null;
  });
  const requirePermission = makeRequirePermission((rule) => metrics.authzDenied.inc({ rule }));
  const csrfHook: Hook = (req, reply) => {
    if (["GET", "HEAD", "OPTIONS"].includes(req.method)) return Promise.resolve();
    return new Promise<void>((ok, fail) => app.csrfProtection(req, reply, ((e?: Error) => (e ? fail(e) : ok())) as never));
  };
  // platform members need a passkey session for everything except their own session and passkey enrollment
  const mfaGate: Hook = async (req) => {
    const a = req.actor!;
    if (!a.amr.includes("hwk") && (await orgs.isPlatformMember(a.userId))) throw mfaRequired();
  };
  const guards: Guards = {
    csrf: csrfHook,
    account: [requireAuth, csrfHook],
    session: [requireAuth, csrfHook, mfaGate],
    staff: [requireAuth, csrfHook, mfaGate, requirePermission("platform_staff", (a) => orgs.isStaff(a.userId))],
  };
  const mfaState = async (userId: string, amr: string[]) => ({
    required: await orgs.isPlatformMember(userId),
    satisfied: amr.includes("hwk"),
    passkeys: await passkeys.count(userId),
  });
  const sessionUser = async (cookieValue: string | undefined) => (await auth.resolve(cookieValue))?.userId ?? null;

  // ---- modules
  await app.register(authPlugin(auth, users, audit, guards, env, mfaState));
  await app.register(passkeysPlugin(passkeys, auth, users, audit, metrics, guards, env, (id) => orgs.isPlatformMember(id)));
  await app.register(oidcPlugin(oidc, apps, auth, audit, env));
  await app.register(usersPlugin(users, guards));
  await app.register(applicationsPlugin(apps, audit, guards));
  await app.register(organizationsPlugin(orgs, audit, guards));
  await app.register(authorizationPlugin(authz, audit, guards));
  await app.register(invitationsPlugin(invitations, audit, guards, sessionUser, env));
  await app.register(auditPlugin(audit, guards));
  await app.register(managementPlugin({ policy, users, orgs, auth, oidc, audit }, guards));

  app.addHook("onClose", close);
  return { app, services };
}
export type Services = Awaited<ReturnType<typeof buildApp>>["services"];
