import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { createLocalJWKSet, type JWTPayload, jwtVerify, SignJWT } from "jose";
import type { ApplicationsService } from "../applications";
import type { AuthService } from "../auth";
import type { AuthorizationService } from "../authorization";
import { ACR, acrOf, atLeast } from "../common/acr";
import { pictureUrl } from "../common/images";
import type { Application, Db } from "../database";
import type { Env } from "../env";
import type { Metrics } from "../observability";
import type { Membership, OrganizationsService } from "../organizations";
import type { UsersService } from "../users";
import { type Grant, type OidcService, SCOPES, type TokenBody } from "./contract";
import { OAuthError } from "./errors";
import { KeyStore } from "./keys";

const sha = (s: string) => createHash("sha256").update(s).digest("hex");
const rand = (prefix: string) => `${prefix}${randomBytes(32).toString("base64url")}`;
const VERIFIER = /^[A-Za-z0-9\-._~]{43,128}$/;

const PROVISIONING = "provisioning";
/** However much a refresh token is used, 90 days after the sign-in the person signs in again. */
const signInEnds = (authTime: Date) => authTime.getTime() + 90 * 24 * 3600_000;

type App = Application;

export class PrismaOidcService implements OidcService {
  private readonly keys: KeyStore;
  constructor(
    private db: Db,
    private d: {
      env: Env;
      users: UsersService;
      orgs: OrganizationsService;
      apps: ApplicationsService;
      authz: AuthorizationService;
      auth: AuthService;
      metrics: Metrics;
      /** the user has access to Aegis itself: a password alone never signs them in */
      hasAegisAccess: (userId: string) => Promise<boolean>;
      /** the user has enrolled a second factor (passkey or TOTP) */
      hasSecondFactor: (userId: string) => Promise<boolean>;
    },
  ) {
    this.keys = new KeyStore(db, d.env.KEY_ENCRYPTION_KEY, d.env.ACCESS_TOKEN_TTL + 300);
  }
  get issuer() {
    return this.d.env.ISSUER.replace(/\/$/, "");
  }
  rotateKey() {
    return this.keys.rotate();
  }
  ensureSigningKey() {
    return this.keys.ensureActive();
  }
  jwks() {
    return this.keys.jwks();
  }
  activeKeySince() {
    return this.keys.activeSince();
  }
  async hasActiveKey() {
    if (!(await this.keys.hasActive())) throw new Error("no active signing key");
    // a key that is there and does not open signs nothing: every sign-in to an application would fail
    await this.keys.signer().catch((cause) => {
      throw new Error("the active signing key does not open with this KEY_ENCRYPTION_KEY", { cause });
    });
  }

  discovery() {
    const i = this.issuer;
    return {
      issuer: i,
      authorization_endpoint: `${i}/authorize`,
      token_endpoint: `${i}/token`,
      userinfo_endpoint: `${i}/userinfo`,
      jwks_uri: `${i}/jwks.json`,
      end_session_endpoint: `${i}/logout`,
      backchannel_logout_supported: true,
      backchannel_logout_session_supported: true,
      response_types_supported: ["code"],
      response_modes_supported: ["query"],
      grant_types_supported: ["authorization_code", "refresh_token", "client_credentials"],
      subject_types_supported: ["public"],
      id_token_signing_alg_values_supported: ["RS256"],
      scopes_supported: [...SCOPES],
      token_endpoint_auth_methods_supported: ["client_secret_basic", "client_secret_post", "none"],
      code_challenge_methods_supported: ["S256"],
      authorization_response_iss_parameter_supported: true,
      prompt_values_supported: ["none", "login"],
      acr_values_supported: Object.values(ACR),
      claims_supported: [
        "sub",
        "iss",
        "aud",
        "exp",
        "iat",
        "auth_time",
        "nonce",
        "sid",
        "amr",
        "acr",
        "name",
        "picture",
        "email",
        "org_id",
        "org_slug",
        "org_role",
        "roles",
        "permissions",
      ],
    };
  }

  async mfaRequired(userId: string, app: App, orgId: string) {
    return this.mfaPolicy(userId, app, orgId, await this.d.orgs.activeMemberships(userId));
  }
  private async mfaPolicy(userId: string, app: App, orgId: string, ms: Membership[]) {
    const policy = app.requireMfa || !!ms.find((m) => m.orgId === orgId)?.requireMfa || (await this.d.hasAegisAccess(userId));
    return policy || (await this.d.hasSecondFactor(userId));
  }

  // ---- /authorize helpers
  async clientForAuthorize(clientId: string | undefined, redirectUri: string | undefined) {
    const app = clientId ? await this.d.apps.getByClientId(clientId) : null;
    // exact match only; a suspended app is not a client at all (the browser is never sent back to it)
    if (app?.status !== "ACTIVE" || !redirectUri || !app.redirectUris.includes(redirectUri)) return null;
    return app;
  }
  /** Orgs the user may sign in to for this app: active membership + access to it (directly or by a group). */
  async eligibleOrgs(userId: string, app: App) {
    const out = [];
    for (const m of await this.d.orgs.activeMemberships(userId)) if (await this.d.authz.claimsFor(m.memberId, app)) out.push(m);
    return out;
  }
  async issueCode(i: Grant & { applicationId: string; redirectUri: string; nonce?: string; codeChallenge: string }) {
    const code = rand("");
    await this.db.authCode.create({
      data: {
        codeHash: sha(code),
        userId: i.userId,
        orgId: i.orgId,
        applicationId: i.applicationId,
        sid: i.sid,
        redirectUri: i.redirectUri,
        scope: i.scope,
        nonce: i.nonce,
        codeChallenge: i.codeChallenge,
        amr: i.amr,
        authTime: i.authTime,
        expiresAt: new Date(Date.now() + 60_000),
      },
    });
    return code;
  }

  // ---- /token
  async authenticateClient(basic: { id: string; secret: string } | null, body: { client_id?: string; client_secret?: string }) {
    if (basic && body.client_secret) throw new OAuthError("invalid_request", "Multiple client authentication methods");
    const clientId = basic?.id ?? body.client_id;
    const app = clientId ? await this.d.apps.getByClientId(clientId) : null;
    if (app?.status !== "ACTIVE" || !this.d.apps.checkSecret(app, basic?.secret ?? body.client_secret))
      throw new OAuthError("invalid_client", "Client authentication failed", 401);
    return app;
  }

  async exchangeCode(app: App, p: { code?: string; redirect_uri?: string; code_verifier?: string }) {
    if (!p.code || !p.redirect_uri || !p.code_verifier)
      throw new OAuthError("invalid_request", "code, redirect_uri and code_verifier are required");
    const codeHash = sha(p.code),
      now = new Date();
    // single use: only one caller can flip usedAt
    const claimed = await this.db.authCode.updateMany({ where: { codeHash, usedAt: null, expiresAt: { gt: now } }, data: { usedAt: now } });
    if (claimed.count !== 1) {
      const prior = await this.db.authCode.findUnique({ where: { codeHash } });
      if (prior?.usedAt && prior.familyId) await this.revoke({ familyId: prior.familyId }); // replay: kill what the code produced
      throw new OAuthError("invalid_grant", "Invalid or expired code");
    }
    const c = (await this.db.authCode.findUnique({ where: { codeHash } }))!;
    if (c.applicationId !== app.id || c.redirectUri !== p.redirect_uri)
      throw new OAuthError("invalid_grant", "Code was not issued to this client or redirect_uri");
    const challenge = createHash("sha256").update(p.code_verifier).digest("base64url");
    const a = Buffer.from(challenge),
      b = Buffer.from(c.codeChallenge);
    if (!VERIFIER.test(p.code_verifier) || a.length !== b.length || !timingSafeEqual(a, b))
      throw new OAuthError("invalid_grant", "PKCE verification failed");

    // signed out everywhere (or a new password) in the minute a code lives: the code goes too
    if (!(await this.d.auth.isLive(c.sid))) throw new OAuthError("invalid_grant", "The session has ended");
    const grant: Grant = { userId: c.userId, orgId: c.orgId, sid: c.sid, scope: c.scope, amr: c.amr, authTime: c.authTime };
    const ctx = await this.currentAccess(grant, app);
    const family = await this.db.refreshFamily.create({
      data: {
        userId: grant.userId,
        orgId: grant.orgId,
        applicationId: app.id,
        sid: grant.sid,
        scope: grant.scope,
        amr: grant.amr,
        authTime: grant.authTime,
      },
    });
    await this.db.authCode.update({ where: { codeHash }, data: { familyId: family.id } });
    this.d.metrics.tokensIssued.inc({ grant_type: "authorization_code" });
    return { body: await this.respond(app, grant, ctx, family.id, c.nonce ?? undefined), orgId: grant.orgId, userId: grant.userId };
  }

  // ---- client credentials: an application's server, for /v1 only (the audience keeps it out of everything else)
  private mayProvision = (a: App | null): a is App => a?.status === "ACTIVE" && a.provisioning && a.clientSecretHash !== null;
  async clientCredentials(app: App) {
    if (!this.mayProvision(app)) throw new OAuthError("unauthorized_client", "Provisioning is not enabled for this application");
    const now = Math.floor(Date.now() / 1000);
    const ttl = this.d.env.ACCESS_TOKEN_TTL;
    const access_token = await this.sign(
      {
        iss: this.issuer,
        sub: app.clientId,
        aud: `${this.issuer}/v1`,
        iat: now,
        exp: now + ttl,
        jti: crypto.randomUUID(),
        client_id: app.clientId,
        scope: PROVISIONING,
      },
      "at+jwt",
    );
    this.d.metrics.tokensIssued.inc({ grant_type: "client_credentials" });
    return { access_token, token_type: "Bearer" as const, expires_in: ttl, scope: PROVISIONING };
  }
  async provisioningClient(token: string) {
    const p = await this.verify(token, { typ: "at+jwt" }).catch(() => null);
    if (p?.aud !== `${this.issuer}/v1` || p.scope !== PROVISIONING || typeof p.client_id !== "string") return null;
    const app = await this.d.apps.getByClientId(p.client_id);
    return this.mayProvision(app) ? app : null;
  }

  async refresh(app: App, p: { refresh_token?: string }) {
    if (!p.refresh_token) throw new OAuthError("invalid_request", "refresh_token is required");
    const hash = sha(p.refresh_token),
      now = new Date();
    const tok = await this.db.refreshToken.findUnique({ where: { tokenHash: hash }, include: { family: true } });
    if (!tok || tok.family.applicationId !== app.id) throw new OAuthError("invalid_grant", "Invalid refresh token");
    const reuse = async () => {
      await this.revoke({ familyId: tok.familyId });
      this.d.metrics.refreshReuse.inc();
      throw new OAuthError("invalid_grant", "Refresh token reuse detected; session revoked", 400, tok.family.userId);
    };
    if (tok.usedAt) return reuse();
    if (tok.family.revokedAt || tok.expiresAt <= now || signInEnds(tok.family.authTime) <= now.getTime())
      throw new OAuthError("invalid_grant", "Invalid refresh token");
    const claimed = await this.db.refreshToken.updateMany({ where: { id: tok.id, usedAt: null }, data: { usedAt: now } });
    if (claimed.count !== 1) return reuse(); // lost a race with a concurrent use of the same token

    const f = tok.family;
    const grant: Grant = { userId: f.userId, orgId: f.orgId, sid: f.sid, scope: f.scope, amr: f.amr, authTime: f.authTime };
    const ctx = await this.currentAccess(grant, app).catch(async (e) => {
      await this.revoke({ familyId: f.id });
      throw e;
    });
    this.d.metrics.tokensIssued.inc({ grant_type: "refresh_token" });
    return { body: await this.respond(app, grant, ctx, f.id), orgId: grant.orgId, userId: grant.userId };
  }

  /** Re-reads live state so suspensions and role changes take effect at issue/refresh time. */
  private async currentAccess(g: Grant, app: App) {
    const user = await this.d.users.byId(g.userId);
    const ms = await this.d.orgs.activeMemberships(g.userId),
      m = ms.find((x) => x.orgId === g.orgId);
    const claims = m && user?.status === "ACTIVE" ? await this.d.authz.claimsFor(m.memberId, app) : null;
    if (!user || !m || !claims) throw new OAuthError("invalid_grant", "Access is no longer granted");
    // a policy switched on after sign-in applies at the next refresh
    if (!atLeast(g.amr, "mfa") && (await this.mfaPolicy(g.userId, app, g.orgId, ms)))
      throw new OAuthError("invalid_grant", "Multi-factor authentication is now required; sign in again");
    await this.d.users.markSeen(user.id); // a person may stay in an application for months without the sign-in page
    return { user, m, claims };
  }

  private async respond(
    app: App,
    g: Grant,
    ctx: Awaited<ReturnType<PrismaOidcService["currentAccess"]>>,
    familyId: string,
    nonce?: string,
  ) {
    const { env } = this.d,
      now = Math.floor(Date.now() / 1000),
      scopes = g.scope.split(" ");
    const base = {
      iss: this.issuer,
      sub: ctx.user.id,
      aud: app.clientId,
      iat: now,
      exp: now + env.ACCESS_TOKEN_TTL,
      sid: g.sid,
      org_id: ctx.m.orgId,
      org_slug: ctx.m.orgSlug,
      org_role: ctx.m.orgRole,
      amr: g.amr,
      acr: acrOf(g.amr),
      auth_time: Math.floor(g.authTime.getTime() / 1000), // both tokens: applications compare it with user.signed_out
    };
    const access = await this.sign(
      {
        ...base,
        jti: crypto.randomUUID(),
        client_id: app.clientId,
        scope: g.scope,
        roles: ctx.claims.roles,
        permissions: ctx.claims.permissions,
      },
      "at+jwt",
    );
    const out: Record<string, unknown> = { access_token: access, token_type: "Bearer", expires_in: env.ACCESS_TOKEN_TTL, scope: g.scope };
    if (scopes.includes("openid")) {
      out.id_token = await this.sign(
        {
          ...base,
          ...(nonce ? { nonce } : {}),
          ...(scopes.includes("profile") ? await this.profile(ctx.user) : {}),
          ...(scopes.includes("email") ? { email: ctx.user.email, email_verified: ctx.user.emailVerifiedAt !== null } : {}),
        },
        "JWT",
      );
    }
    if (scopes.includes("offline_access")) {
      const rt = rand("aegis_rt_");
      await this.db.refreshToken.create({
        data: {
          familyId,
          tokenHash: sha(rt),
          expiresAt: new Date(Math.min(Date.now() + env.REFRESH_TOKEN_TTL * 1000, signInEnds(g.authTime))),
        },
      });
      out.refresh_token = rt;
    }
    return out as TokenBody;
  }

  /** what the scope `profile` gives, in the id_token and in /userinfo */
  private async profile(u: { id: string; name: string; avatarUpdatedAt: Date | null }) {
    const key = u.avatarUpdatedAt && (await this.d.users.pictureKey(u.id));
    return { name: u.name, ...(key ? { picture: pictureUrl(this.issuer, key) } : {}) };
  }

  private async sign(payload: JWTPayload, typ: string) {
    const { kid, key } = await this.keys.signer();
    return new SignJWT(payload).setProtectedHeader({ alg: "RS256", kid, typ }).sign(key);
  }

  // ---- /userinfo, logout
  logoutToken(clientId: string, sub: string, sid: string) {
    const iat = Math.floor(Date.now() / 1000);
    const events = { "http://schemas.openid.net/event/backchannel-logout": {} };
    return this.sign({ iss: this.issuer, sub, aud: clientId, iat, exp: iat + 120, jti: crypto.randomUUID(), sid, events }, "logout+jwt");
  }
  async verify(token: string, opts: { typ?: string; ignoreExpiry?: boolean } = {}) {
    const { payload, protectedHeader } = await jwtVerify(token, createLocalJWKSet(await this.keys.jwks()), {
      issuer: this.issuer,
      algorithms: ["RS256"],
      clockTolerance: opts.ignoreExpiry ? 315_360_000 : 5,
    });
    if (opts.typ && protectedHeader.typ !== opts.typ) throw new Error("wrong token type");
    return payload;
  }
  async userinfo(token: string) {
    let p: JWTPayload;
    try {
      p = await this.verify(token, { typ: "at+jwt" });
    } catch {
      throw new OAuthError("invalid_token", "Invalid access token", 401);
    }
    // an application's own token names no person
    if (typeof p.org_id !== "string") throw new OAuthError("invalid_token", "Invalid access token", 401);
    const user = await this.d.users.byId(p.sub!);
    const m = (await this.d.orgs.activeMemberships(p.sub!)).find((x) => x.orgId === p.org_id);
    if (user?.status !== "ACTIVE" || !m) throw new OAuthError("invalid_token", "Access revoked", 401);
    const scopes = String(p.scope ?? "").split(" ");
    return {
      sub: user.id,
      org_id: m.orgId,
      org_slug: m.orgSlug,
      org_role: m.orgRole,
      ...(scopes.includes("profile") ? await this.profile(user) : {}),
      ...(scopes.includes("email") ? { email: user.email, email_verified: user.emailVerifiedAt !== null } : {}),
    };
  }

  /** Revokes refresh-token families. Access tokens die by TTL (<= ACCESS_TOKEN_TTL). */
  async revoke(w: { familyId?: string; userId?: string; orgId?: string; sid?: string; applicationId?: string }) {
    const { familyId, ...rest } = w;
    await this.db.refreshFamily.updateMany({
      where: { revokedAt: null, ...rest, ...(familyId ? { id: familyId } : {}) },
      data: { revokedAt: new Date() },
    });
  }
  /** org + user pair: a member suspended/removed from one org */
  revokeUserInOrg = (userId: string, orgId: string) => this.revoke({ userId, orgId });
}
