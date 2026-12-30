import { fileURLToPath } from "node:url";
import cookie from "@fastify/cookie";
import csrf from "@fastify/csrf-protection";
import formbody from "@fastify/formbody";
import helmet from "@fastify/helmet";
import rateLimit from "@fastify/rate-limit";
import view from "@fastify/view";
import { Eta } from "eta";
import Fastify, { type FastifyBaseLogger, type FastifyRequest, LogController } from "fastify";
import { serializerCompiler, validatorCompiler, type ZodTypeProvider } from "fastify-type-provider-zod";
import Redis from "ioredis";
import { type ApplicationsService, applicationsPlugin } from "./applications";
import { PrismaApplicationsService, toDto as toAppDto } from "./applications/service";
import { type AuditService, auditPlugin } from "./audit";
import { PrismaAuditService } from "./audit/service";
import { type AuthService, authPlugin, CONSOLE_COOKIE, rememberBrowser, SID_COOKIE } from "./auth";
import { PrismaAuthService } from "./auth/service";
import {
  type AegisPermissionsService,
  type AuthorizationService,
  aegisPlugin,
  authorizationPlugin,
  type OrgGroupsService,
  orgGroupsPlugin,
  type PolicyService,
} from "./authorization";
import { PrismaAegisPermissionsService } from "./authorization/aegis-permissions";
import { PrismaOrgGroupsService } from "./authorization/org-groups";
import { RulesPolicyService } from "./authorization/policy";
import { PrismaAuthorizationService } from "./authorization/service";
import { atLeast, canManageFactors, type Factors, hasFactor } from "./common/acr";
import { makeRequireAuth, makeRequirePermission } from "./common/auth";
import { type Brand, clientIdOf, inkOn } from "./common/brand";
import { type Cache, noCache, redisCache } from "./common/cache";
import { registerDocs } from "./common/docs";
import { installErrorHandler, ipNotAllowed, mfaRequired } from "./common/errors";
import type { Guards, Hook } from "./common/guards";
import { ipList } from "./common/ip-list";
import { knownBrowser } from "./common/known-browser";
import { createLogger } from "./common/logger";
import { type Mailer, mailOn } from "./common/mailer";
import { trustHops } from "./common/origin";
import { genReqId } from "./common/request-id";
import { sealer } from "./common/seal";
import { registerSites, rewriteFor, sitesOf } from "./common/sites";
import { registerStatic } from "./common/static";
import { type CredentialsService, credentialsPlugin } from "./credentials";
import { PrismaCredentialsService } from "./credentials/service";
import { createDb, type Db } from "./database";
import type { Env } from "./env";
import { type FederationService, federationPlugin, GOOGLE_COOKIE, type GoogleClient } from "./federation";
import { googleClient } from "./federation/google";
import { PrismaFederationService } from "./federation/service";
import { type InvitationsService, invitationsPlugin } from "./invitations";
import { PrismaInvitationsService } from "./invitations/service";
import type { MaintenanceService } from "./maintenance";
import { PrismaMaintenanceService } from "./maintenance/service";
import { healthPagePlugin, managementPlugin } from "./management";
import {
  type Check,
  countMigrationsOnDisk,
  createHistory,
  createMetrics,
  type Metrics,
  observabilityPlugin,
  runChecks,
} from "./observability";
import { type OidcService, oidcPlugin } from "./oidc";
import { PrismaOidcService } from "./oidc/service";
import { type OrganizationsService, organizationsPlugin } from "./organizations";
import { PrismaOrganizationsService } from "./organizations/service";
import { overviewPlugin } from "./overview";
import { PrismaOverviewService } from "./overview/service";
import { type PasskeysService, passkeysPlugin } from "./passkeys";
import { PrismaPasskeysService } from "./passkeys/service";
import { type ProvisioningService, provisioningPlugin } from "./provisioning";
import { PrismaProvisioningService } from "./provisioning/service";
import { type RecoveryCodesService, recoveryPlugin } from "./recovery";
import { PrismaRecoveryCodesService } from "./recovery/service";
import type { SettingsService } from "./settings";
import { liveMailer, PrismaSettingsService } from "./settings/service";
import { type TotpService, totpPlugin } from "./totp";
import { PrismaTotpService } from "./totp/service";
import { type UsersService, usersPlugin } from "./users";
import { PrismaUsersService } from "./users/service";
import { type WebhooksService, webhooksPlugin } from "./webhooks";
import { PrismaWebhooksService } from "./webhooks/service";

/** Composition root: plain constructor injection, no container. */
/** pages a person sees on the way into an application */
const BRANDED = new Set(["/login", "/login/stepup", "/login/recovery-codes", "/forgot", "/password", "/invite", "/authorize"]);

/** the account bootstrap recreates at every start (SEED_*): it cannot be deleted or suspended */
const seedLogin = (env: Env) => (env.SEED_OWNER_LOGIN && env.SEED_OWNER_PASSWORD ? env.SEED_OWNER_LOGIN : null);

export async function buildApp(
  env: Env,
  opts: { logStream?: { write(line: string): void }; cache?: Cache; mailer?: Mailer | null; google?: GoogleClient } = {},
) {
  const metrics = createMetrics();
  // optional Redis (REDIS_URL): shared rate-limit counters and the read cache. Without it: in-memory limits, no cache.
  const redis = env.REDIS_URL
    ? new Redis(env.REDIS_URL, { connectTimeout: 1000, maxRetriesPerRequest: 1, enableOfflineQueue: false })
    : null;
  const cache =
    opts.cache ?? (redis ? redisCache(redis, (msg, err) => app.log.warn({ ns: "cache", err: (err as Error).message }, msg)) : noCache);
  const { db, pool, close } = createDb(env.DATABASE_URL, {
    onQuery: (model, operation, s) => metrics.dbDuration.observe({ model, operation }, s),
  });
  metrics.watchPool(pool);

  // ---- services
  const policy: PolicyService = new RulesPolicyService((rule) => metrics.authzDenied.inc({ rule }));
  const aegisPerms: AegisPermissionsService = new PrismaAegisPermissionsService(db, policy, env.SEED_OWNER_LOGIN);
  const users: UsersService = new PrismaUsersService(db);
  const credentials: CredentialsService = new PrismaCredentialsService(db);
  const audit: AuditService = new PrismaAuditService(db, {
    info: (o, msg) => app.log.info(o, msg),
    warn: (o, msg) => app.log.warn(o, msg),
  });
  const apps: ApplicationsService = new PrismaApplicationsService(db, cache);
  const orgs: OrganizationsService = new PrismaOrganizationsService(db, policy, aegisPerms);
  const groups: OrgGroupsService = new PrismaOrgGroupsService(db, { orgs, policy });
  const authz: AuthorizationService = new PrismaAuthorizationService(db, { orgs, apps, policy });
  const issuer = new URL(env.ISSUER);
  const sites = sitesOf(env);
  const passkeys: PasskeysService = new PrismaPasskeysService(db, {
    metrics,
    cache,
    warn: (msg) => app.log.warn({ ns: "passkeys" }, msg),
    rpId: env.WEBAUTHN_RP_ID || issuer.hostname,
    rpName: env.SERVICE_NAME,
    origins: env.WEBAUTHN_ORIGINS
      ? env.WEBAUTHN_ORIGINS.split(",")
          .map((o) => o.trim())
          .filter(Boolean)
      : [issuer.origin],
  });
  const known = knownBrowser(env.KEY_ENCRYPTION_KEY);
  const auth: AuthService = new PrismaAuthService(db, {
    users,
    credentials,
    metrics,
    sessionTtl: env.SESSION_TTL,
    known,
  });
  const settings: SettingsService = new PrismaSettingsService(db, cache, sealer(env.KEY_ENCRYPTION_KEY), env);
  const totp: TotpService = new PrismaTotpService(db, { sealer: sealer(env.KEY_ENCRYPTION_KEY), issuer: env.SERVICE_NAME, metrics, cache });
  const recovery: RecoveryCodesService = new PrismaRecoveryCodesService(db, { metrics, cache });
  const clearFactors = async (userId: string, which: readonly ("passkeys" | "totp" | "recovery" | "google")[]) => {
    await Promise.all([
      which.includes("passkeys") && passkeys.removeAll(userId),
      which.includes("totp") && totp.remove(userId),
      which.includes("recovery") && recovery.removeAll(userId),
      which.includes("google") && federation.unlink(userId),
    ]);
  };
  const factors = async (userId: string): Promise<Factors> => ({
    passkeys: await passkeys.count(userId),
    totp: await totp.enabled(userId),
  });
  const hasAegisAccess = (userId: string) => aegisPerms.hasAccess(userId);
  const hasSecondFactor = async (userId: string) => hasFactor(await factors(userId));
  const oidc: OidcService = new PrismaOidcService(db, { env, users, orgs, apps, authz, auth, metrics, hasSecondFactor });
  const invitations: InvitationsService = new PrismaInvitationsService(db, { orgs, authz, groups, users, credentials, policy });
  const provisioning: ProvisioningService = new PrismaProvisioningService(db, { invitations, issuer: env.ISSUER });
  const webhooks: WebhooksService = new PrismaWebhooksService(db, {
    apps,
    orgs,
    users,
    authz,
    sealer: sealer(env.KEY_ENCRYPTION_KEY),
    logoutToken: (clientId, sub, sid) => oidc.logoutToken(clientId, sub, sid),
    metrics,
    production: env.NODE_ENV === "production",
    warn: (msg, err) => app.log.warn({ ns: "webhooks", err: (err as Error).message }, msg),
  });
  /** the person left: this session, its tokens and what each application opened with it */
  const endSession = async (sid: string) => {
    await auth.revokeSession(sid); // first: no code is exchanged after the applications are listed
    await webhooks.sessionEnded(sid);
    await oidc.revoke({ sid });
  };
  const google =
    opts.google ??
    (env.GOOGLE_CLIENT_ID
      ? googleClient({
          clientId: env.GOOGLE_CLIENT_ID,
          clientSecret: env.GOOGLE_CLIENT_SECRET!,
          redirectUri: `${issuer.origin}/login/google/callback`,
        })
      : null);
  const federation: FederationService = new PrismaFederationService(db, {
    google,
    metrics,
    warn: (msg, err) => app.log.warn({ ns: "google", err: (err as Error).message }, msg),
  });
  const maintenance: MaintenanceService = new PrismaMaintenanceService(db, {
    info: (o, msg) => app.log.info(o, msg),
    warn: (o, msg) => app.log.warn(o, msg),
  });
  const services: Services = {
    maintenance,
    federation,
    webhooks,
    provisioning,
    db,
    aegisPerms,
    users,
    credentials,
    audit,
    apps,
    orgs,
    authz,
    groups,
    auth,
    oidc,
    invitations,
    policy,
    metrics,
    passkeys,
    totp,
    recovery,
  };

  const logger = await createLogger(env, { logStream: opts.logStream });
  const app = Fastify({
    loggerInstance: logger as FastifyBaseLogger, // keep the default logger type every plugin is typed against
    genReqId,
    logController: new LogController({ disableRequestLogging: true }), // we write one access line ourselves
    trustProxy: env.TRUST_PROXY > 0 ? trustHops(env.TRUST_PROXY) : false,
    rewriteUrl: rewriteFor(sites),
  }).withTypeProvider<ZodTypeProvider>();
  app.setValidatorCompiler(validatorCompiler);
  app.setSerializerCompiler(serializerCompiler);
  installErrorHandler(app);

  await registerDocs(app, env.NODE_ENV !== "production");
  await app.register(helmet, {
    contentSecurityPolicy: {
      directives: {
        "form-action": null as never,
        "style-src": ["'self'", "'unsafe-inline'"],
        ...sites.csp,
      },
    },
    crossOriginResourcePolicy: { policy: sites.resources },
  });
  await registerSites(app, sites);
  await app.register(cookie);
  await app.register(formbody);
  await app.register(csrf, {
    cookieKey: "__Host-aegis_csrf",
    cookieOpts: { path: "/", secure: true, httpOnly: true, sameSite: "strict" },
    getToken: (req) => (req.headers["x-csrf-token"] as string | undefined) ?? (req.body as { _csrf?: string } | undefined)?._csrf,
  });
  await registerStatic(app, sites, env.NODE_ENV === "development");
  if (redis) {
    redis.on("error", (e) =>
      app.log.warn({ ns: "redis", err: e.message }, "redis unavailable: rate limiting and cache are off until it is back"),
    );
    app.addHook("onClose", async () => void (await redis.quit().catch(() => undefined)));
  }
  // REDIS_URL: one counter for all replicas. If Redis is down, requests are let through (skipOnError) rather than refused.
  await app.register(rateLimit, {
    global: false,
    ...(redis ? { redis, nameSpace: "aegis-rl:", skipOnError: true } : {}),
    onExceeded: (req) => metrics.rateLimitHits.inc({ route: req.routeOptions?.url ?? "unmatched" }),
  });
  const viewsDir = fileURLToPath(new URL("./views", import.meta.url));
  // `v` busts the browser cache of the page scripts on every start (deploy): `/static/x.js?v=<%= it.v %>`
  const assetVersion = Date.now().toString(36);
  await app.register(view, {
    engine: { eta: new Eta({ views: viewsDir }) },
    root: viewsDir,
    // the links under the sign-in pages: getters, so each page shows what the console set last
    defaultContext: {
      v: assetVersion,
      get helpUrl() {
        return settings.linksNow().helpUrl;
      },
      get privacyUrl() {
        return settings.linksNow().privacyUrl;
      },
    },
  });
  await settings.links().catch(() => undefined); // no database (contracts generation): the env's links

  const checks: Check[] = [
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
  ];
  await app.register(observabilityPlugin({ metrics, metricsToken: env.METRICS_TOKEN, checks }));

  // ---- guards
  /** the API on its own address takes only the console's cookie */
  const sessionOf = (req: FastifyRequest) =>
    sites.of(req.headers.host) === "api" ? auth.resolveConsole(req.cookies[CONSOLE_COOKIE]) : auth.resolve(req.cookies[SID_COOKIE]);
  const requireAuth = makeRequireAuth(async (req) => {
    const s = await sessionOf(req);
    return s ? { userId: s.userId, sid: s.sid, amr: s.amr } : null;
  });
  const requirePermission = makeRequirePermission((rule) => metrics.authzDenied.inc({ rule }));
  const csrfHook: Hook = (req, reply) => {
    if (["GET", "HEAD", "OPTIONS"].includes(req.method)) return Promise.resolve();
    return new Promise<void>((ok, fail) => app.csrfProtection(req, reply, ((e?: Error) => (e ? fail(e) : ok())) as never));
  };
  // members of an org that demands it and users with a second factor need a session at level mfa or above, except for their own session and step-up
  const staffIps = env.STAFF_ALLOWED_IPS ? ipList(env.STAFF_ALLOWED_IPS) : null;
  /** STAFF_ALLOWED_IPS: the address it refuses, or null. Only who has access to Aegis: the owners of companies come from anywhere. */
  const refusedIp = async (userId: string, ip: string) => (staffIps && !staffIps(ip) && (await hasAegisAccess(userId)) ? ip : null);
  const mfaGate: Hook = async (req) => {
    const a = req.actor!;
    const refused = await refusedIp(a.userId, req.ip);
    if (refused) throw ipNotAllowed(refused);
    if (!atLeast(a.amr, "mfa") && ((await orgs.needsSecondFactor(a.userId)) || (await hasSecondFactor(a.userId)))) throw mfaRequired();
  };
  // adding or removing a factor needs the strongest factor the user already has: a leaked password (or code) cannot plant the attacker's own
  const factorGate: Hook = async (req) => {
    const a = req.actor!;
    if (!canManageFactors(a.amr, await factors(a.userId))) throw mfaRequired();
  };
  const guards: Guards = {
    csrf: csrfHook,
    account: [requireAuth, csrfHook],
    factors: [requireAuth, csrfHook, factorGate],
    session: [requireAuth, csrfHook, mfaGate],
    // the Aegis permissions, read from the database on every request (never cached)
    can: (p) => [requireAuth, csrfHook, mfaGate, requirePermission(p, async (a) => (await aegisPerms.scope(a.userId, null)).has(p))],
    canInOrg: (p) => [
      requireAuth,
      csrfHook,
      mfaGate,
      requirePermission(p, async (a, req) => {
        const orgId = (req.query as { orgId?: unknown } | undefined)?.orgId; // validated by the route schema before this hook
        return (await aegisPerms.scope(a.userId, typeof orgId === "string" ? orgId : null)).has(p);
      }),
    ],
  };
  const mfaState = async (userId: string, amr: readonly string[]) => {
    const f = await factors(userId);
    const required = hasFactor(f) || (await orgs.needsSecondFactor(userId));
    return { required, satisfied: atLeast(amr, "mfa"), ...f, recoveryCodes: await recovery.remaining(userId) };
  };
  // a session still waiting for its second factor is not "signed in" for invitations
  const sessionUser = async (cookieValue: string | undefined) => {
    const s = await auth.resolve(cookieValue);
    if (!s) return null;
    const m = await mfaState(s.userId, s.amr);
    return !m.required || m.satisfied ? s.userId : null;
  };
  // the SMTP of the console, else the env's, read at each send; a test may pass its own (null: off)
  const mailer = opts.mailer !== undefined ? opts.mailer : liveMailer(settings, env.NODE_ENV === "production");

  // ---- modules
  /** the app named in an /authorize return_to (null = Aegis itself): its name and icon on the sign-in page */
  const brandOf = async (clientId: string | null | undefined): Promise<Brand | null> => {
    const a = clientId ? await apps.getByClientId(clientId) : null;
    if (a?.status !== "ACTIVE") return null;
    const { name, brandColor: color, redirectUris, googleLogin } = a;
    const home = redirectUris[0] ? new URL(redirectUris[0]).origin : null;
    return { name, clientId: a.clientId, iconUrl: toAppDto(a).iconUrl, color, ink: inkOn(color ?? "#000000"), home, googleLogin };
  };
  const remember = rememberBrowser({ known, users, mailer, issuer: env.ISSUER, brandOf });
  const appNameFor = (returnTo: string) => brandOf(clientIdOf(returnTo));
  // every page rendered on the way to an application knows it (`it.brand`): the layout shows its look when it has one
  app.addHook("preHandler", async (req, reply) => {
    if (!BRANDED.has(req.routeOptions.url ?? "")) return;
    const posted = (req.body as { return_to?: unknown } | undefined)?.return_to;
    const brand = await brandOf(clientIdOf(req.method === "POST" && typeof posted === "string" ? posted : req.url));
    reply.locals = { ...reply.locals, brand };
  });
  await app.register(
    authPlugin(
      auth,
      users,
      audit,
      guards,
      env,
      mfaState,
      appNameFor,
      () => mailOn(mailer),
      async () => !!(await settings.feedback()).url,
      {
        enabled: federation.enabled,
        cookie: GOOGLE_COOKIE,
        pending: (v) => federation.pending(v),
        confirm: (v, userId) => federation.confirm(v, userId),
      },
      refusedIp,
      sites,
      remember,
      endSession,
    ),
  );
  await app.register(
    federationPlugin(
      { federation, auth, credentials, audit, brandOf, mfaState, passkeys: (id) => passkeys.count(id), remember },
      guards,
      env,
    ),
  );
  await app.register(
    credentialsPlugin(
      credentials,
      audit,
      guards,
      env,
      mailer,
      async (userId) => {
        await Promise.all([auth.revokeUserSessions(userId), oidc.revoke({ userId }), webhooks.signedOut(userId)]);
      },
      async (userId) => {
        // the factors of who has access to Aegis go only by hand (POST /admin/users/:id/reset-factors): a mailbox is not enough
        if (!(await hasAegisAccess(userId))) await clearFactors(userId, ["passkeys", "totp", "recovery", "google"]);
      },
      brandOf,
    ),
  );
  await app.register(
    passkeysPlugin(passkeys, auth, users, audit, metrics, guards, env, factors, (id) => orgs.needsSecondFactor(id), remember),
  );
  await app.register(totpPlugin(totp, auth, users, audit, guards, env, factors, (id) => orgs.needsSecondFactor(id)));
  await app.register(recoveryPlugin(recovery, auth, audit, guards, env, factors));
  await app.register(
    oidcPlugin(oidc, apps, auth, audit, env, endSession, {
      emailOf: async (id) => (await users.mustGet(id)).email,
      orgIcon: (id) => orgs.icon(id),
    }),
  );
  await app.register(usersPlugin(users, aegisPerms, guards));
  await app.register(
    applicationsPlugin(apps, audit, guards, (applicationId) => oidc.revoke({ applicationId }), env.NODE_ENV === "production"),
  );
  await app.register(organizationsPlugin(orgs, audit, guards));
  await app.register(overviewPlugin(new PrismaOverviewService(db, aegisPerms), orgs, guards));
  await app.register(authorizationPlugin(authz, audit, guards));
  await app.register(orgGroupsPlugin(groups, audit, guards));
  await app.register(aegisPlugin(aegisPerms, audit, guards, (userId) => credentials.revokeLinks(userId)));
  await app.register(invitationsPlugin(invitations, audit, guards, sessionUser, env, mailer));
  await app.register(
    provisioningPlugin({ prov: provisioning, oidc, audit, credentials, invitations, mailer, issuer: env.ISSUER, brandOf }),
  );
  await app.register(webhooksPlugin(webhooks, audit, guards));
  await app.register(auditPlugin(audit, users, apps, guards));
  const factorSummary = async (userId: string) => ({
    passkeys: await passkeys.count(userId),
    totp: await totp.enabled(userId),
    recoveryCodes: await recovery.remaining(userId),
    google: (await federation.of(userId))?.email ?? null,
  });
  await app.register(
    managementPlugin(
      {
        policy,
        aegisPerms,
        users,
        orgs,
        invitations,
        authz,
        auth,
        oidc,
        audit,
        credentials,
        mailer,
        issuer: env.ISSUER,
        webhooks,
        clearFactors,
        factorSummary,
        health: () => runChecks(checks),
        settings,
        production: env.NODE_ENV === "production",
        seedLogin: seedLogin(env),
      },
      guards,
    ),
  );

  const history = createHistory(metrics);
  await app.register(
    healthPagePlugin(
      {
        history,
        webhooks,
        audit,
        oidc,
        redis: !!redis,
        pool: () => ({ total: pool.totalCount, idle: pool.idleCount, waiting: pool.waitingCount }),
        logDir: env.LOG_FILE && env.LOG_LEVEL !== "silent" ? env.LOG_DIR : null,
      },
      guards,
    ),
  );

  app.addHook("onClose", async () => {
    history.stop();
    await maintenance.stop();
    await webhooks.stop(); // what is on its way finishes before the database closes
    await close();
  });
  return { app, services, mailer };
}
/** Everything the composition root builds, typed by contract: callers (bootstrap, tests) never see an implementation. */
export type Services = {
  db: Db;
  webhooks: WebhooksService;
  maintenance: MaintenanceService;
  federation: FederationService;
  provisioning: ProvisioningService;
  aegisPerms: AegisPermissionsService;
  metrics: Metrics;
  policy: PolicyService;
  users: UsersService;
  credentials: CredentialsService;
  audit: AuditService;
  apps: ApplicationsService;
  orgs: OrganizationsService;
  authz: AuthorizationService;
  groups: OrgGroupsService;
  auth: AuthService;
  oidc: OidcService;
  invitations: InvitationsService;
  passkeys: PasskeysService;
  totp: TotpService;
  recovery: RecoveryCodesService;
};
