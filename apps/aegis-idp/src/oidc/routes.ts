import type { FastifyError, FastifyReply, FastifyRequest } from "fastify";
import { z } from "zod";
import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import { hasZodFastifySchemaValidationErrors } from "fastify-type-provider-zod";
import type { Env } from "../env";
import type { ApplicationsService } from "../applications";
import { SID_COOKIE, type AuthService } from "../auth";
import type { AuditService } from "../audit";
import { uniformErrorHandler } from "../common/errors";
import { OAuthError } from "./errors";
import { op, type Parts } from "../common/openapi";
import { authorizeQuery, logoutQuery, oauthError, tokenBody, tokenResponse, userinfoResponse } from "./schemas";
import { ACR_MFA, SCOPES, type OidcService } from "./service";

const noStore = { "cache-control": "no-store", pragma: "no-cache" };
const B64 = /^Basic (.+)$/i;

function basicCreds(h?: string) {
  const m = h && B64.exec(h);
  if (!m?.[1]) return null;
  const [id, ...rest] = Buffer.from(m[1], "base64").toString().split(":");
  try { return id ? { id: decodeURIComponent(id), secret: decodeURIComponent(rest.join(":")) } : null; } catch { return null; }
}
function withParams(base: string, params: Record<string, string | undefined>) {
  const u = new URL(base);
  for (const [k, v] of Object.entries(params)) if (v !== undefined) u.searchParams.set(k, v);
  return u.toString();
}

export const oidcRoutes = (
  oidc: OidcService, apps: ApplicationsService, auth: AuthService, audit: AuditService, env: Pick<Env, "RATE_LIMIT_MAX">,
): FastifyPluginAsyncZod => async (app) => {

  // OAuth endpoints use RFC 6749 errors instead of the uniform JSON error shape.
  app.setErrorHandler((err, req, reply) => {
    if (err instanceof OAuthError) {
      if (err.status === 401) reply.header("www-authenticate", req.url.startsWith("/userinfo") ? `Bearer error="${err.error}"` : 'Basic realm="aegis"');
      return reply.status(err.status).headers(noStore).send({ error: err.error, error_description: err.description });
    }
    if (hasZodFastifySchemaValidationErrors(err) && (req.url.startsWith("/token"))) {
      return reply.status(400).headers(noStore).send({ error: "invalid_request", error_description: "Malformed request" });
    }
    return uniformErrorHandler(err as FastifyError, req, reply);
  });

  app.get("/.well-known/openid-configuration", { schema: op({ tag: "OIDC", summary: "OpenID Provider configuration", description: "Discovery document (RFC 8414 / OIDC Discovery). Cached for 5 minutes. Lists RS256 signing, S256 PKCE only, supported scopes and endpoints.", who: "Public.", auth: "none" }, { response: { 200: z.object({ issuer: z.string() }).passthrough() } }) }, async (_req, reply) =>
    reply.header("cache-control", "public, max-age=300").send(oidc.discovery()));
  app.get("/jwks.json", { schema: op({ tag: "OIDC", summary: "JSON Web Key Set", description: "Public signing keys: the active key plus retired keys until their tokens expire. Clients should cache and refetch on an unknown `kid`.", who: "Public.", auth: "none" }, { response: { 200: z.object({ keys: z.array(z.object({}).passthrough()) }) } }) }, async (_req, reply) =>
    reply.header("cache-control", "public, max-age=300").send(await oidc.keys.jwks()));

  // ---- /authorize
  const authorize = async (q: z.infer<typeof authorizeQuery>, req: FastifyRequest, reply: FastifyReply) => {
    // the same request as a GET URL: used for the login round-trip (POST bodies can't be replayed through a redirect) and the org picker
    const selfUrl = (extra: Record<string, string> = {}) => {
      const u = new URLSearchParams(Object.entries({ ...q, ...extra }).filter(([, v]) => v !== undefined) as [string, string][]);
      return `/authorize?${u}`;
    };
    const client = await oidc.clientForAuthorize(q.client_id, q.redirect_uri);
    if (!client) return reply.status(400).view("message.eta", { title: "Invalid request", message: "Unknown client or redirect URI." });
    const redirectUri = q.redirect_uri!;
    const fail = (error: string, description: string) =>
      reply.redirect(withParams(redirectUri, { error, error_description: description, state: q.state, iss: oidc.issuer }), 303);

    if (q.response_type !== "code") return fail("unsupported_response_type", "Only response_type=code is supported");
    if (!q.code_challenge || q.code_challenge_method !== "S256" || !/^[A-Za-z0-9_-]{43}$/.test(q.code_challenge))
      return fail("invalid_request", "PKCE with code_challenge_method=S256 is required");
    const scopes = (q.scope ?? "").split(" ").filter(Boolean);
    if (!scopes.includes("openid")) return fail("invalid_scope", "scope must include openid");
    if (q.prompt && !["none", "login"].includes(q.prompt)) return fail("invalid_request", "Unsupported prompt value");
    if (q.prompt === "login") return fail("login_required", "prompt=login is not supported: re-authentication cannot be forced");
    const scope = [...new Set(scopes.filter((s) => (SCOPES as readonly string[]).includes(s)))].join(" ");

    const session = await auth.resolve(req.cookies[SID_COOKIE]);
    if (!session) {
      if (q.prompt === "none") return fail("login_required", "No active session");
      return reply.redirect(`/login?return_to=${encodeURIComponent(selfUrl())}`, 303);
    }
    req.logActorId = session.userId;
    const orgs = await oidc.eligibleOrgs(session.userId, client);
    let chosen = q.org ? orgs.find((o) => o.orgSlug === q.org) : orgs.length === 1 ? orgs[0] : undefined;
    if (q.org && !chosen) return fail("access_denied", "No access to the requested organization");
    if (!orgs.length) return fail("access_denied", "No access to this application");
    if (!chosen) {
      if (q.prompt === "none") return fail("interaction_required", "Organization selection required");
      return reply.view("picker.eta", {
        appName: client.name,
        orgs: orgs.map((o) => ({ name: o.orgName, orgRole: o.orgRole, href: selfUrl({ org: o.orgSlug }) })),
      });
    }
    req.logOrgId = chosen.orgId;
    const wantsMfa = (q.acr_values ?? "").split(" ").includes(ACR_MFA);
    if (!session.amr.includes("hwk") && (wantsMfa || await oidc.mfaRequired(session.userId, client, chosen.orgId))) {
      if (q.prompt === "none") return fail("interaction_required", "A passkey sign-in is required");
      return reply.redirect(`/login/stepup?return_to=${encodeURIComponent(selfUrl({ org: chosen.orgSlug }))}`, 303);
    }
    const code = await oidc.issueCode({
      userId: session.userId, orgId: chosen.orgId, sid: session.sid, scope, amr: session.amr, authTime: session.authTime,
      applicationId: client.id, redirectUri, nonce: q.nonce, codeChallenge: q.code_challenge,
    });
    await audit.record({ action: "oidc.authorize", actorId: session.userId, orgId: chosen.orgId, targetType: "application", targetId: client.id, requestId: req.id });
    return reply.redirect(withParams(redirectUri, { code, state: q.state, iss: oidc.issuer }), 303);
  };
  const doc = "Authorization Code + PKCE (S256). GET and POST (form) are both supported (OIDC Core 3.1.2.1). A bad client_id/redirect_uri renders an error page and never redirects.";
  app.get("/authorize", { schema: op({ tag: "OIDC", summary: "Authorization endpoint (GET)", description: doc, who: "Browsers, on behalf of an application.", auth: "none", errors: [] }, { querystring: authorizeQuery, response: { 400: z.string().describe("HTML error page for an invalid client_id/redirect_uri (never a redirect)"), 303: z.null().describe("redirect: to the login page, the org picker, or back to redirect_uri with code or error") } }) }, (req, reply) => authorize(req.query, req, reply));
  app.post("/authorize", { schema: op({ tag: "OIDC", summary: "Authorization endpoint (POST, form)", description: doc, who: "Browsers, on behalf of an application.", auth: "none", errors: [] }, { body: authorizeQuery, response: { 400: z.string().describe("HTML error page for an invalid client_id/redirect_uri (never a redirect)"), 303: z.null().describe("redirect") } }) }, (req, reply) => authorize(req.body, req, reply));

  // ---- /token
  app.post("/token", {
    schema: op({ tag: "OIDC", summary: "Token endpoint", description: "Exchanges an authorization code (with the PKCE verifier) or a refresh token. Confidential clients authenticate with `client_secret_basic` or `client_secret_post`; public clients send `client_id` only. Refresh tokens are issued only with the `offline_access` scope and rotate on every use; reusing a rotated token revokes the whole family. Responses carry `Cache-Control: no-store`. Errors follow RFC 6749 §5.2.", who: "Applications (server side).", auth: "none", errors: [429] }, { body: tokenBody, response: { 200: tokenResponse, 400: oauthError.describe("invalid_request | invalid_grant | unsupported_grant_type"), 401: oauthError.describe("invalid_client") } }),
    config: { rateLimit: { max: env.RATE_LIMIT_MAX * 30, timeWindow: "1 minute" } },
  }, async (req, reply) => {
    const client = await oidc.authenticateClient(basicCreds(req.headers.authorization), req.body);
    reply.headers(noStore);
    const g = req.body.grant_type;
    if (g !== "authorization_code" && g !== "refresh_token") throw new OAuthError("unsupported_grant_type", "Supported: authorization_code, refresh_token");
    const r = g === "authorization_code" ? await oidc.exchangeCode(client, req.body) : await oidc.refresh(client, req.body);
    req.logActorId = r.userId; req.logOrgId = r.orgId;
    return r.body;
  });

  // ---- /userinfo
  const userinfo = async (req: { headers: { authorization?: string } }) => {
    const m = /^Bearer (.+)$/i.exec(req.headers.authorization ?? "");
    if (!m?.[1]) throw new OAuthError("invalid_token", "Bearer token required", 401);
    return oidc.userinfo(m[1]);
  };
  const uiSchema = op({ tag: "OIDC", summary: "UserInfo", description: "Returns identity and active-org claims for a valid access token. Fails if the user or membership is no longer active.", who: "Applications holding an access token (Bearer).", auth: "none", errors: [] }, { response: { 200: userinfoResponse.passthrough(), 401: oauthError.describe("invalid_token") } });
  app.get("/userinfo", { schema: uiSchema }, userinfo);
  app.post("/userinfo", { schema: { ...uiSchema, summary: "UserInfo (POST)" } }, userinfo);

  // ---- RP-initiated logout
  const logout = async (q: { id_token_hint?: string; post_logout_redirect_uri?: string; state?: string }, cookie: string | undefined, reqId: string, reply: any) => {
    await auth.revokeToken(cookie);
    let redirect: string | undefined;
    if (q.id_token_hint) {
      try {
        const p = await oidc.verify(q.id_token_hint, { ignoreExpiry: true });
        if (typeof p.sid === "string") { await auth.revokeSession(p.sid); await oidc.revoke({ sid: p.sid }); }
        const client = typeof p.aud === "string" ? await apps.getByClientId(p.aud) : null;
        if (client && q.post_logout_redirect_uri && client.postLogoutRedirectUris.includes(q.post_logout_redirect_uri))
          redirect = withParams(q.post_logout_redirect_uri, { state: q.state });
        await audit.record({ action: "oidc.logout", actorId: p.sub, requestId: reqId });
      } catch { /* invalid hint: still signed the cookie session out, never redirect */ }
    }
    reply.clearCookie(SID_COOKIE, { path: "/" });
    return redirect ? reply.redirect(redirect, 303) : reply.view("message.eta", { title: "Signed out", message: "You have been signed out of Aegis." });
  };
  const lo = <P extends Parts>(summary: string, parts: P) => op({ tag: "OIDC", summary, description: "RP-initiated logout. Ends the Aegis session and revokes the refresh tokens of the session in `id_token_hint`. Redirects to `post_logout_redirect_uri` only if it exactly matches one registered for the client in the hint; otherwise shows a signed-out page.", who: "Browsers.", auth: "none", errors: [] }, parts);
  app.get("/logout", { schema: lo("End session (GET)", { querystring: logoutQuery }) }, (req, reply) => logout(req.query, req.cookies[SID_COOKIE], req.id, reply));
  app.post("/logout", { schema: lo("End session (POST)", { body: logoutQuery }) }, (req, reply) => logout(req.body, req.cookies[SID_COOKIE], req.id, reply));
};
