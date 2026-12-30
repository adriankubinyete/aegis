import type { FastifyError, FastifyReply, FastifyRequest } from "fastify";
import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import { hasZodFastifySchemaValidationErrors } from "fastify-type-provider-zod";
import { z } from "zod";
import type { ApplicationsService } from "../applications";
import type { AuditService } from "../audit";
import { type AuthService, type ResolvedSession, SID_COOKIE } from "../auth";
import { atLeast, type Level, maxLevel, onlyGoogle, requestedLevel } from "../common/acr";
import { uniformErrorHandler } from "../common/errors";
import { appIconUrl, imageDataUrl, type StoredImage } from "../common/images";
import { op, type Parts } from "../common/openapi";
import type { Env } from "../env";
import { type OidcService, SCOPES } from "./contract";
import { OAuthError } from "./errors";
import { authorizeQuery, logoutQuery, oauthError, tokenBody, tokenResponse, userinfoResponse } from "./schemas";

const noStore = { "cache-control": "no-store", pragma: "no-cache" };
const B64 = /^Basic (.+)$/i;

function basicCreds(h?: string) {
  const m = h && B64.exec(h);
  if (!m?.[1]) return null;
  const [id, ...rest] = Buffer.from(m[1], "base64").toString().split(":");
  try {
    return id ? { id: decodeURIComponent(id), secret: decodeURIComponent(rest.join(":")) } : null;
  } catch {
    return null;
  }
}
function withParams(base: string, params: Record<string, string | undefined>) {
  const u = new URL(base);
  for (const [k, v] of Object.entries(params)) if (v !== undefined) u.searchParams.set(k, v);
  return u.toString();
}

type Fail = { error: string; description: string };
const PKCE_CHALLENGE = /^[A-Za-z0-9_-]{43}$/;

/** /authorize checks answered with an error redirect. Returns the recognised scopes when all pass. */
function checkAuthorizeParams(q: AuthorizeQuery): Fail | { scope: string } {
  if (q.response_type !== "code") return { error: "unsupported_response_type", description: "Only response_type=code is supported" };
  if (!q.code_challenge || q.code_challenge_method !== "S256" || !PKCE_CHALLENGE.test(q.code_challenge))
    return { error: "invalid_request", description: "PKCE with code_challenge_method=S256 is required" };
  const scopes = (q.scope ?? "").split(" ").filter(Boolean);
  if (!scopes.includes("openid")) return { error: "invalid_scope", description: "scope must include openid" };
  if (q.prompt && !["none", "login"].includes(q.prompt)) return { error: "invalid_request", description: "Unsupported prompt value" };
  if (q.max_age !== undefined && !/^\d{1,9}$/.test(q.max_age))
    return { error: "invalid_request", description: "max_age must be a whole number of seconds" };
  return { scope: [...new Set(scopes.filter((s) => (SCOPES as readonly string[]).includes(s)))].join(" ") };
}

/** The org a sign-in resolves to: an error, the org, or none when the user must pick one. */
function pickOrg<O extends { orgSlug: string }>(orgs: O[], slug?: string): Fail | { org?: O } {
  if (slug) {
    const org = orgs.find((o) => o.orgSlug === slug);
    return org ? { org } : { error: "access_denied", description: "No access to the requested organization" };
  }
  if (!orgs.length) return { error: "access_denied", description: "No access to this application" };
  return { org: orgs.length === 1 ? orgs[0] : undefined };
}

type AuthorizeQuery = z.infer<typeof authorizeQuery>;
type Client = NonNullable<Awaited<ReturnType<OidcService["clientForAuthorize"]>>>;
/** The same request as a GET URL: for the login round-trip (a POST body can't be replayed through a redirect) and the org picker. */
const selfUrl = (q: AuthorizeQuery, extra: Record<string, string> = {}) =>
  `/authorize?${new URLSearchParams(Object.entries({ ...q, ...extra }).filter(([, v]) => v !== undefined) as [string, string][])}`;
/** The same request in this organization; `picked` tells that Aegis put it there, not the application. */
const inOrg = (q: AuthorizeQuery, org: string) => selfUrl(q, q.org ? {} : { org, picked: "1" });

const forced = (q: AuthorizeQuery) => q.prompt === "login" || q.max_age !== undefined || q.auth_after !== undefined;
/**
 * Must the person sign in again? `auth_after` is ours: on the way to the login page it takes the place of prompt and
 * max_age, so coming back does not ask forever, and coming back without signing in asks again. All of this travels
 * through the browser, so someone can edit it out: the application has to check `auth_time` (the SDK does).
 */
function stale(q: AuthorizeQuery, { authTime, amr }: ResolvedSession): boolean {
  if (forced(q) && onlyGoogle(amr)) return true;
  if (q.auth_after && /^\d{1,15}$/.test(q.auth_after)) return authTime.getTime() < Number(q.auth_after);
  if (q.prompt === "login") return true;
  return q.max_age !== undefined && authTime.getTime() + Number(q.max_age) * 1000 <= Date.now();
}
/** Where the person signs in, and comes back from. */
function loginUrl(q: AuthorizeQuery): string {
  const { prompt: _p, max_age: _m, auth_after: _a, ...rest } = q;
  return `/login?return_to=${encodeURIComponent(forced(q) ? selfUrl(rest, { auth_after: String(Date.now()) }) : selfUrl(q))}`;
}

const wwwAuthenticate = (url: string, err: OAuthError) =>
  url.startsWith("/userinfo") ? `Bearer error="${err.error}"` : 'Basic realm="aegis"';

type AuthorizeDeps = {
  oidc: OidcService;
  auth: AuthService;
  audit: AuditService;
  /** what the choice of organization shows */
  emailOf: (userId: string) => Promise<string>;
  orgIcon: (orgId: string) => Promise<StoredImage | null>;
};
/** Icons travel inside the page (256 KiB each at most): the first ones only, the others show their initial. */
const PICKER_ICONS = 12;
type Grant = { client: Client; session: ResolvedSession; orgId: string; scope: string };
/** Issues the code for a fully resolved sign-in and redirects back to the application. */
const issue = async (d: AuthorizeDeps, q: AuthorizeQuery, req: FastifyRequest, reply: FastifyReply, g: Grant) => {
  const code = await d.oidc.issueCode({
    userId: g.session.userId,
    orgId: g.orgId,
    sid: g.session.sid,
    scope: g.scope,
    amr: g.session.amr,
    authTime: g.session.authTime,
    applicationId: g.client.id,
    redirectUri: q.redirect_uri!,
    nonce: q.nonce,
    codeChallenge: q.code_challenge!,
  });
  await d.audit.record({
    action: "oidc.authorize",
    actorId: g.session.userId,
    orgId: g.orgId,
    targetType: "application",
    targetId: g.client.id,
    requestId: req.id,
  });
  return reply.redirect(withParams(q.redirect_uri!, { code, state: q.state, iss: d.oidc.issuer }), 303);
};
/** The level the session lacks, or null: the RP asks for it (`acr_values`) or the app/org/Aegis/user policy needs mfa. */
const stepUpLevel = async (d: AuthorizeDeps, q: AuthorizeQuery, g: Grant): Promise<Level | null> => {
  const policy = (await d.oidc.mfaRequired(g.session.userId, g.client, g.orgId)) ? "mfa" : "password";
  const need = maxLevel(requestedLevel(q.acr_values), policy);
  return atLeast(g.session.amr, need) ? null : need;
};

// Steps: client + redirect URI (else error page), parameters, session (else login), org (else picker), MFA (else step-up), code.
const authorize = async (d: AuthorizeDeps, q: AuthorizeQuery, req: FastifyRequest, reply: FastifyReply) => {
  const client = await d.oidc.clientForAuthorize(q.client_id, q.redirect_uri);
  if (!client) {
    req.logError = { error: "unknown_client", reason: "Unknown client_id, or redirect_uri not registered" };
    return reply.status(400).view("message.eta", { title: "Requisição inválida", message: "Não foi possível identificar o aplicativo." });
  }
  const fail = (f: Fail) => {
    req.logError = { error: f.error, reason: f.description }; // the answer is a 303: without this it looks like a success
    return reply.redirect(
      withParams(q.redirect_uri!, { error: f.error, error_description: f.description, state: q.state, iss: d.oidc.issuer }),
      303,
    );
  };
  const silent = q.prompt === "none";

  const params = checkAuthorizeParams(q);
  if ("error" in params) return fail(params);
  const session = await d.auth.resolve(req.cookies[SID_COOKIE]);
  if (!session || stale(q, session))
    return silent
      ? fail({ error: "login_required", description: "No active session, or the last sign-in is too old" })
      : reply.redirect(loginUrl(q), 303);
  req.logActorId = session.userId;

  const orgs = await d.oidc.eligibleOrgs(session.userId, client);
  const picked = pickOrg(orgs, q.org);
  if ("error" in picked) return fail(picked);
  if (!picked.org) {
    if (silent) return fail({ error: "interaction_required", description: "Organization selection required" });
    const icons = orgs.filter((o) => o.orgIconUpdatedAt).slice(0, PICKER_ICONS);
    const iconOf = new Map(await Promise.all(icons.map(async (o) => [o.orgId, imageDataUrl(await d.orgIcon(o.orgId))] as const)));
    return reply.view("picker.eta", {
      app: { name: client.name, iconUrl: appIconUrl(client) },
      orgs: orgs.map((o) => ({
        name: o.orgName,
        orgRole: o.orgRole,
        icon: iconOf.get(o.orgId),
        href: inOrg(q, o.orgSlug),
      })),
      account: { email: await d.emailOf(session.userId), switchUrl: loginUrl(q) },
    });
  }
  req.logOrgId = picked.org.orgId;

  const grant = { client, session, orgId: picked.org.orgId, scope: params.scope };
  const need = await stepUpLevel(d, q, grant);
  if (need)
    return silent
      ? fail({ error: "interaction_required", description: "A stronger sign-in is required" })
      : reply.redirect(`/login/stepup?level=${need}&return_to=${encodeURIComponent(inOrg(q, picked.org.orgSlug))}`, 303);
  return issue(d, q, req, reply, grant);
};

export const oidcRoutes =
  (
    oidc: OidcService,
    apps: ApplicationsService,
    auth: AuthService,
    audit: AuditService,
    env: Pick<Env, "RATE_LIMIT_MAX">,
    endSession: (sid: string) => Promise<void>,
    picker: Pick<AuthorizeDeps, "emailOf" | "orgIcon">,
  ): FastifyPluginAsyncZod =>
  async (app) => {
    // OAuth endpoints use RFC 6749 errors instead of the uniform JSON error shape.
    app.setErrorHandler((err, req, reply) => {
      if (err instanceof OAuthError) {
        req.logError = { error: err.error, reason: err.description };
        req.logActorId ??= err.userId;
        if (err.status === 401) reply.header("www-authenticate", wwwAuthenticate(req.url, err));
        return reply.status(err.status).headers(noStore).send({ error: err.error, error_description: err.description });
      }
      if (hasZodFastifySchemaValidationErrors(err) && req.url.startsWith("/token")) {
        req.logError = { error: "invalid_request", reason: "Malformed request" };
        return reply.status(400).headers(noStore).send({ error: "invalid_request", error_description: "Malformed request" });
      }
      return uniformErrorHandler(err as FastifyError, req, reply);
    });

    app.get(
      "/.well-known/openid-configuration",
      {
        schema: op(
          {
            tag: "OIDC",
            summary: "OpenID Provider configuration",
            description:
              "Discovery document (RFC 8414 / OIDC Discovery). Cached for 5 minutes. Lists RS256 signing, S256 PKCE only, supported scopes and endpoints.",
            who: "Public.",
            auth: "none",
          },
          { response: { 200: z.object({ issuer: z.string() }).passthrough() } },
        ),
      },
      async (_req, reply) => reply.header("cache-control", "public, max-age=300").send(oidc.discovery()),
    );
    app.get(
      "/jwks.json",
      {
        schema: op(
          {
            tag: "OIDC",
            summary: "JSON Web Key Set",
            description:
              "Public signing keys: the active key plus retired keys until their tokens expire. Clients should cache and refetch on an unknown `kid`.",
            who: "Public.",
            auth: "none",
          },
          { response: { 200: z.object({ keys: z.array(z.object({}).passthrough()) }) } },
        ),
      },
      async (_req, reply) => reply.header("cache-control", "public, max-age=300").send(await oidc.jwks()),
    );

    // ---- /authorize
    const doc =
      "Authorization Code + PKCE (S256). GET and POST (form) are both supported (OIDC Core 3.1.2.1). A bad client_id/redirect_uri renders an error page and never redirects.";
    app.get(
      "/authorize",
      {
        schema: op(
          {
            tag: "OIDC",
            summary: "Authorization endpoint (GET)",
            description: doc,
            who: "Browsers, on behalf of an application.",
            auth: "none",
            errors: [],
          },
          {
            querystring: authorizeQuery,
            response: {
              400: z.string().describe("HTML error page for an invalid client_id/redirect_uri (never a redirect)"),
              303: z.null().describe("redirect: to the login page, the org picker, or back to redirect_uri with code or error"),
            },
          },
        ),
      },
      (req, reply) => authorize({ oidc, auth, audit, ...picker }, req.query, req, reply),
    );
    app.post(
      "/authorize",
      {
        schema: op(
          {
            tag: "OIDC",
            summary: "Authorization endpoint (POST, form)",
            description: doc,
            who: "Browsers, on behalf of an application.",
            auth: "none",
            errors: [],
          },
          {
            body: authorizeQuery,
            response: {
              400: z.string().describe("HTML error page for an invalid client_id/redirect_uri (never a redirect)"),
              303: z.null().describe("redirect"),
            },
          },
        ),
      },
      (req, reply) => authorize({ oidc, auth, audit, ...picker }, req.body, req, reply),
    );

    // ---- /token
    app.post(
      "/token",
      {
        schema: op(
          {
            tag: "OIDC",
            summary: "Token endpoint",
            description:
              "Exchanges an authorization code (with the PKCE verifier) or a refresh token. With `client_credentials`, a confidential application with provisioning on gets its own token for `/v1` (no person, no refresh token). Confidential clients authenticate with `client_secret_basic` or `client_secret_post`; public clients send `client_id` only. Refresh tokens are issued only with the `offline_access` scope and rotate on every use; reusing a rotated token revokes the whole family. They expire after 30 days without use, and 90 days after the sign-in in any case: then `invalid_grant`. Responses carry `Cache-Control: no-store`. Errors follow RFC 6749 §5.2.",
            who: "Applications (server side).",
            auth: "none",
            errors: [429],
          },
          {
            body: tokenBody,
            response: {
              200: tokenResponse,
              400: oauthError.describe("invalid_request | invalid_grant | unauthorized_client | unsupported_grant_type"),
              401: oauthError.describe("invalid_client"),
            },
          },
        ),
        config: { rateLimit: { max: env.RATE_LIMIT_MAX * 30, timeWindow: "1 minute" } },
      },
      async (req, reply) => {
        const client = await oidc.authenticateClient(basicCreds(req.headers.authorization), req.body);
        reply.headers(noStore);
        const g = req.body.grant_type;
        if (g === "client_credentials") return oidc.clientCredentials(client);
        if (g !== "authorization_code" && g !== "refresh_token")
          throw new OAuthError("unsupported_grant_type", "Supported: authorization_code, refresh_token, client_credentials");
        const r = g === "authorization_code" ? await oidc.exchangeCode(client, req.body) : await oidc.refresh(client, req.body);
        req.logActorId = r.userId;
        req.logOrgId = r.orgId;
        return r.body;
      },
    );

    // ---- /userinfo
    const userinfo = async (req: { headers: { authorization?: string } }) => {
      const m = /^Bearer (.+)$/i.exec(req.headers.authorization ?? "");
      if (!m?.[1]) throw new OAuthError("invalid_token", "Bearer token required", 401);
      return oidc.userinfo(m[1]);
    };
    const uiSchema = op(
      {
        tag: "OIDC",
        summary: "UserInfo",
        description:
          "Returns identity and active-org claims for a valid access token. Fails if the user or membership is no longer active.",
        who: "Applications holding an access token (Bearer).",
        auth: "none",
        errors: [],
      },
      { response: { 200: userinfoResponse.passthrough(), 401: oauthError.describe("invalid_token") } },
    );
    app.get("/userinfo", { schema: uiSchema }, userinfo);
    app.post("/userinfo", { schema: { ...uiSchema, summary: "UserInfo (POST)" } }, userinfo);

    // ---- RP-initiated logout
    type LogoutQuery = { id_token_hint?: string; post_logout_redirect_uri?: string; state?: string };
    /** Who asks, by their id_token (expired is fine); null: none, or not one of ours. */
    const hinted = async (hint: string | undefined, reqId: string) => {
      if (!hint) return null;
      try {
        const p = await oidc.verify(hint, { ignoreExpiry: true });
        const client = typeof p.aud === "string" ? await apps.getByClientId(p.aud) : null;
        return { userId: p.sub, sid: typeof p.sid === "string" ? p.sid : null, client };
      } catch (e) {
        app.log.warn({ ns: "oidc", reqId, err: (e as Error).message }, "logout hint refused");
        return null; // the cookie session is still signed out, never redirect
      }
    };
    /** Leaves everything: the session of the hint and the one of this browser, which may be another. */
    const leaveAll = async (hintSid: string | null | undefined, cookie: string | undefined) => {
      const mine = (await auth.resolve(cookie))?.sid;
      for (const sid of new Set([hintSid, mine])) if (sid) await endSession(sid);
      await auth.revokeToken(cookie);
    };
    /** true: only this application was left. Aegis is just the way in to an integrated one, so leaving it leaves nothing else. */
    const leave = async (by: Awaited<ReturnType<typeof hinted>>, cookie: string | undefined, reply: FastifyReply) => {
      if (by?.client?.kind === "INTEGRATED" && by.sid) {
        await oidc.revoke({ sid: by.sid, applicationId: by.client.id });
        return true;
      }
      await leaveAll(by?.sid, cookie);
      reply.clearCookie(SID_COOKIE, { path: "/" });
      return false;
    };
    const logout = async (q: LogoutQuery, cookie: string | undefined, reqId: string, reply: FastifyReply) => {
      const by = await hinted(q.id_token_hint, reqId);
      const client = by?.client;
      const onlyIt = await leave(by, cookie, reply);
      if (by) await audit.record({ action: "oidc.logout", actorId: by.userId, applicationId: client?.id, requestId: reqId });
      const uri = q.post_logout_redirect_uri; // only an exactly registered one
      if (uri && client?.postLogoutRedirectUris.includes(uri)) return reply.redirect(withParams(uri, { state: q.state }), 303);
      if (!onlyIt)
        return reply.view("message.eta", {
          title: "Sessão encerrada",
          message: "Você saiu da sua conta com segurança.",
          action: { href: "/login", label: "Entrar novamente" },
        });
      const home = client!.redirectUris[0]; // http(s) only (redirectUri in applications/schemas.ts)
      return reply.view("message.eta", {
        title: "Sessão encerrada",
        message: "Você saiu de",
        app: client!.name,
        action: home && { href: new URL(home).origin, label: "Entrar novamente" },
      });
    };
    const lo = <P extends Parts>(summary: string, parts: P) =>
      op(
        {
          tag: "OIDC",
          summary,
          description:
            "RP-initiated logout. Ends the Aegis session, revokes its refresh tokens and tells every application entered with it (back-channel logout). When the client in `id_token_hint` is `INTEGRATED`, only its own refresh tokens end and the Aegis session stays. Redirects to `post_logout_redirect_uri` only if it exactly matches one registered for the client in the hint; otherwise shows a signed-out page.",
          who: "Browsers.",
          auth: "none",
          errors: [],
        },
        parts,
      );
    app.get("/logout", { schema: lo("End session (GET)", { querystring: logoutQuery }) }, (req, reply) =>
      logout(req.query, req.cookies[SID_COOKIE], req.id, reply),
    );
    app.post("/logout", { schema: lo("End session (POST)", { body: logoutQuery }) }, (req, reply) =>
      logout(req.body, req.cookies[SID_COOKIE], req.id, reply),
    );
  };
