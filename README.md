# Aegis

Central Identity Provider for Falevox. OIDC (Authorization Code + PKCE) implemented with `jose`; users are global, access is per organization and per application.

Bun · Fastify · TypeScript strict · Prisma + PostgreSQL · Zod everywhere (`fastify-type-provider-zod`) · Scalar docs.

```
apps/aegis-idp       the IdP (Fastify)           apps/aegis-console   Phase 3 (SSR admin UI)
packages/contracts   Zod schemas (token claims)  packages/sdk         tiny OIDC RP helper (workspace:*)
examples/demo-app-a|b  example RPs               examples/e2e.ts      end-to-end proof against a running IdP
docs/integration-guide.md   registry-free integration (plain jose + JWKS) and what is NOT supported
```

## Run

```bash
docker compose -f docker-compose.dev.yml up -d   # Postgres on :5433 (dev only)
cd apps/aegis-idp && cp .env.example .env       # set KEY_ENCRYPTION_KEY: openssl rand -base64 32
bun install && bunx prisma migrate deploy && bunx prisma generate
bun run dev                                    # http://localhost:3000
```

First boot is idempotent: creates the signing key, the single PLATFORM org (`falevox`) and, if `SEED_OWNER_*` are set, its first owner. `/readyz` is green once the key exists.

- Docs: `/docs` (**Aegis Integration API**) and `/docs/admin` (**Aegis Management API**)
- `bun test` (policy unit tests, DB-constraint tests, full OIDC/HTTP flow, observability), `bun run typecheck`
- Demo (throwaway database only: it enrolls a software passkey for the owner): with the IdP running, `bun examples/e2e.ts` registers an app + org + invited user, starts `demo-app-a`, and drives a real browser-style login.
- Management API auth: `POST /admin/session {email,password}` sets `__Host-aegis_sid` and returns `csrfToken`; send it as `x-csrf-token` on POST/PUT/PATCH/DELETE (the CSRF cookie is `__Host-aegis_csrf`). Don't send `content-type: application/json` on body-less requests.
- `__Host-` cookies require `Secure`; Chrome accepts them on `http://localhost`, Safari does not. Use Chrome (or https) for local browser logins.

## Tooling

- Version: one SemVer for the whole system (root `package.json`), shown in `/healthz` and the OpenAPI `info.version`. `bun run release` bumps it from the Conventional Commits since the last tag, updates every `package.json` and `CHANGELOG.md`, commits and tags (`bun run release:dry` to preview). Optional: run it when you want a release, nothing runs it automatically.
- `bun run lint` (Biome: lint + format, cognitive complexity max 15 per function), `bun run lint:fix`.
- `bun run lint:deps` (dependency-cruiser, `.dependency-cruiser.cjs`): no runtime import cycles; a module imports another only through its `index.ts`; `common/` never reaches into modules; an `index.ts` never exports the implementation; only `src/app.ts` imports a `service.ts`/`policy.ts` from outside its module; services and contracts use other modules with type-only imports (dependency inversion).
- Pre-commit hook (Lefthook, `lefthook.yml`, installed by `bun install`): Biome on staged files (auto-fixed and re-staged), architecture rules, typecheck, contracts in sync. Tests run in CI (they need PostgreSQL). Skip once with `LEFTHOOK=0`.

## Architecture rules

Each module in `apps/aegis-idp/src/<module>`: `contract.ts` (the service interface, e.g. `PasskeysService`, plus public types and constants), `service.ts` (the one implementation, e.g. `PrismaPasskeysService implements PasskeysService`, logic + own Prisma access), `index.ts` (only public surface: contract + plugin), `routes.ts` (thin, depends on the interface), `schemas.ts` (Zod). `src/app.ts` is the composition root (plain constructor injection): the only place that names an implementation; `Services` is typed by the interfaces. Modules import each other only through `index.ts` and never touch another module's tables. Cross-cutting pieces live in `src/common` (request id, `requireAuth`, `requirePermission`, uniform errors) and `observability`.

**Read cache** (`src/common/cache.ts`, Redis when `REDIS_URL` is set, otherwise off): only hot, rarely written rows: applications (by id and `client_id`), the platform role behind the staff/MFA gates (positive answers only), and each user's factor counts (passkeys, authenticator app, recovery codes left). A key is read and invalidated only by the service that owns the table, right after the write (after the commit); every key also expires in 60 s. Never cached: sessions, refresh tokens and codes, WebAuthn challenges, TOTP and recovery-code use, token claims (roles/permissions), memberships, audit. If Redis fails, reads go to Postgres. The tests run every suite through a JSON-serializing in-memory cache, so a missed invalidation fails them.

Two deliberate details: `authorization/policy.ts` (`RulesPolicyService`) is pure and has no DB access, so `organizations` can use it without a module cycle; `management` holds the cross-module admin actions (suspensions revoke sessions and refresh families).

## Model and rules

- DB enforces: one PLATFORM org (partial unique index); `Application.slug` immutable (trigger); AppAccess only for entitled apps, only for a member of the same org (composite FKs); a role holds only permissions of its own app, and AppAccess only roles of its own app. All covered by `test/db.test.ts`.
- Permission key `<app-slug>:<resource>:<action>`, derived from the immutable slug. Roles are per application, with a `delegable` flag.
- **Invitations**: the org page in the console (or `POST /admin/orgs/:id/invitations`) creates a 7-day, single-use link `ISSUER/invite#<token>`. With `SMTP_URL` + `MAIL_FROM` set it is emailed (plain text); otherwise, or if the send fails, the console shows the link once to send by hand. The token is in the URL fragment, so browsers never send it to the server or a proxy log. The `/invite` page creates the account (name + password) or, for an existing account, asks to sign in as the invited email (a session still waiting for its second factor does not count). Gmail: `SMTP_URL=smtp://user%40gmail.com:<app password>@smtp.gmail.com:587`, with an App Password, never the account password.
- Delegation (all in `PolicyService`, tested in `test/policy.test.ts`): platform OWNER/ADMIN manage any org, entitlements and the catalog (owner-level power in client orgs; inside the platform org their real role counts). Org OWNER: full control. Org ADMIN: invites MEMBERs only, suspends MEMBERs only, assigns only `delegable` roles of entitled apps, never touches OWNERs. Role assignment is checked on the diff, so an ADMIN cannot strip non-delegable roles either. Last-owner protection is race-safe (org row lock). Non-members get 404 on other tenants.
- Platform admins get no automatic access inside client apps: tokens depend only on `AppAccess`.
- Suspension: users (sessions + all refresh families), orgs (all families of the org), members (that user's families in that org). Sessions are user-level, so suspending an org revokes its refresh families and blocks `/authorize` for it rather than killing unrelated sessions. Refresh re-reads live state, so a suspension, removal or role change takes effect at the next refresh at the latest (access tokens live 5 min, `ACCESS_TOKEN_TTL`).

## Second factors: passkeys and authenticator apps (Phase 2)

- **Levels** (`src/common/acr.ts`, the only place that reads `amr`): `password` (`pwd`) < `mfa` (`otp`: password + authenticator code, or `rec`: a recovery code; email/SMS codes later) < `phr` (`hwk`+`user`: passkey, phishing-resistant). Tokens carry `acr` `urn:aegis:acr:password|mfa|phr`; discovery lists them in `acr_values_supported`.
- **When a second factor is required** (level mfa, so a passkey or a code): the application or the organization sets `requireMfa`, the user belongs to the platform org (any role), the user has enrolled any factor (a password alone never signs in a user who has one), or the RP sends `acr_values=urn:aegis:acr:mfa`. `acr_values=urn:aegis:acr:phr` asks for a passkey specifically. A session below the level goes to `/login/stepup` (`prompt=none` gets `interaction_required`); refresh re-checks the policy, so switching `requireMfa` on or enrolling a factor stops password refresh tokens at the next refresh. Step-up keeps the session id (`sid`), rotates the cookie and resets `auth_time`.
- **Adding or removing a factor** needs the strongest factor the user already has: a passkey session if they have a passkey, else a code. So a leaked password (or password + code) cannot plant the attacker's own factor. Platform members with no factor get a restricted session that can only enroll one (trust on first use: whoever holds the password first enrolls), and cannot remove their last one (`409`).
- **Passkeys**: WebAuthn with `@simplewebauthn/server`: discoverable, user verification required, `none` attestation. Challenges are server-side, single use, 5 min, bound to the user and session for step-up and enrollment. The browser side uses the native WebAuthn JSON API (`src/static/passkey.js`, console `Security` page); no client library.
- **Authenticator apps (TOTP)**: `otpauth` (RFC 6238, SHA-1, 6 digits, 30 s, ±1 step), QR code as SVG by `uqr`. One per user. The secret is encrypted at rest with `KEY_ENCRYPTION_KEY` (same AES-GCM as the signing keys). Enrollment is pending, bound to the session that started it, until its first code is confirmed (10 min). A code is accepted once (the last accepted time step is stored); 5 wrong codes in a row lock it for 15 minutes.
- **Recovery codes**: 10 single-use codes (`xxxx-xxxx-xxxx-xxxx`, 64 random bits, stored as SHA-256). Shown once: on `/login/recovery-codes` right after the user's first factor, or when regenerated on the console Security page (the old set stops working). A code signs in at level `mfa` (amr `rec`) and lets that session remove and add factors, so the user replaces the lost one on their own.
- **Staff reset**: when a user lost everything (codes included), a platform OWNER/ADMIN calls `POST /admin/users/:id/reset-factors` (console Users page): passkeys, authenticator app and codes are deleted, sessions and refresh tokens revoked, `user.factors_reset` audited. Platform OWNER/ADMIN accounts only by a platform OWNER; never yourself. Confirm the person out of band first: whoever holds the password enrolls the next factor.
- **rpID** (`WEBAUTHN_RP_ID`; default the `ISSUER` hostname, `docker-compose.yml` sets `auth.aegis.falevox.com.br`, the same host as the IdP) is permanent: changing it invalidates every passkey. Set it deliberately before the first production enrollment. `WEBAUTHN_ORIGINS` defaults to the `ISSUER` origin.
- Tests use a software authenticator (`test/soft-authenticator.ts`); it proves the server side, not a real browser or device. `examples/e2e.ts` keeps its owner passkey in `examples/.e2e-owner-passkey.json` (gitignored).

## OIDC choices

- Which org is in the token: `/authorize` offers the user's orgs that are entitled to the app and where they have AppAccess. One eligible org is used automatically; several show a picker, or pass `org=<slug>`. `prompt=none` returns `interaction_required` when a choice is needed.
- Refresh tokens are issued with scope `offline_access`; rotate on every use; reuse (or a race) revokes the family. Auth codes: 60 s, single use (atomic claim), SHA-256 at rest; replay revokes what the code produced.
- RS256 signing keys in DB; private JWK AES-GCM encrypted with `KEY_ENCRYPTION_KEY`. `POST /admin/signing-keys/rotate` retires the old key; it stays in the JWKS for `ACCESS_TOKEN_TTL + 5 min`.
- `/authorize` with a bad `client_id`/`redirect_uri` renders an error page and never redirects. `/token` uses RFC 6749 errors with `Cache-Control: no-store`. Not supported list: `docs/integration-guide.md`.

## Observability

- One JSON access-log line per request (pino): request id, method, route **template**, status, duration, actor id, org id. Incoming `x-request-id` is kept only if it is short and clean. Authorization/cookies/passwords/tokens/codes/secrets are redacted; no request bodies or query strings are logged.
- `GET /metrics` (bearer `METRICS_TOKEN`, or private network when unset; required in production): `http_request_duration_seconds` (5 ms to 5 s buckets), `http_requests_total{status_class,status}`, `aegis_logins_total{method,result}`, `aegis_tokens_issued_total`, `aegis_refresh_token_reuse_total`, `aegis_rate_limit_hits_total`, `aegis_passkey_ceremonies_total` (Phase 2), `aegis_authz_denied_total{rule}`, `aegis_db_query_duration_seconds`, `aegis_db_pool_connections`, `aegis_readiness{check}`, default process metrics. Percentiles come from `histogram_quantile`.
- `GET /healthz` (liveness, no deps) and `GET /readyz` (database, migrations applied, active signing key; per-check status and latency). The image HEALTHCHECK uses `/readyz`.
- Business audit log is a DB table (`AuditEvent`), separate from logs. Staff read it in the console (Audit page) or with `GET /admin/audit`: filters by organization, actor email, action prefix and dates; cursor pages of up to 200 (`{ items, nextCursor }`).
- Optional stack: `docker compose -f docker-compose.observability.yml up -d` (Prometheus :9090, Grafana :3001, dashboard "Aegis Overview" provisioned, 3 alert rules in `observability/alerts.yml`: down/not-ready, 5xx rate, refresh-token reuse).

## Deploy (Dokploy)

`docker-compose.yml` has `aegis-db` and `aegis-idp` (unique service names, all config from env, required vars fail fast; no DB port published; dev Postgres lives in `docker-compose.dev.yml`). Set `ISSUER`, `KEY_ENCRYPTION_KEY`, `METRICS_TOKEN`, `AEGIS_DB_PASSWORD`, `SEED_OWNER_*` (first boot), `TRUST_PROXY=1` (hops) is preset; the compose file publishes no ports, so route the domain to `aegis-idp:3000`. The container runs `prisma migrate deploy` then the TS source. Back up `KEY_ENCRYPTION_KEY` with the database: without it the stored signing keys are unreadable.

## Known limits

- Rate limiting is per instance (in memory) unless `REDIS_URL` is set: then the counters are shared by every replica. If Redis goes down, requests are let through (rate limiting off) and a warning is logged.
- Expired codes, sessions and refresh tokens are not purged yet (planned maintenance job). Expired WebAuthn challenges are purged when new ones are created.
- A user who lost every factor and every recovery code needs the staff reset. If no platform staff can sign in at all, the escape hatch is SQL (then sign in with the password and enroll again): `DELETE FROM "PasskeyCredential" WHERE "userId" = (SELECT id FROM "User" WHERE email = '<email>'); DELETE FROM "TotpCredential" WHERE "userId" = (SELECT id FROM "User" WHERE email = '<email>'); DELETE FROM "RecoveryCode" WHERE "userId" = (SELECT id FROM "User" WHERE email = '<email>');`

## Console and generated contracts

`apps/aegis-console` (React + Vite + Tailwind, shadcn-style components) is built to `dist/` and served by the IdP at `/console/` (same origin, so the session cookie works). `packages/contracts` is **generated** from the OpenAPI spec: `bun run generate`; `bun run check:contracts` (CI and the console build) fails if it is out of sync. `docs/spikes.md` has the Phase 0 spikes (`apps/aegis-idp/spikes/`).

Console appearance (Appearance page, saved in the browser's localStorage only): a **style**, `modern` (default) or `cgit` (flat, monospace, striped tables, after phonevox/upload-only-api), and **colors**: a preset or 4 custom base colors, light/dark/system. `src/theme.ts` derives every color token from the 4 base colors and keeps text at WCAG 4.5:1 (`bun test` in the console checks every preset); components use only the tokens in `src/styles.css`. `public/theme-boot.js` paints the saved choice before React loads (external file: the CSP blocks inline scripts). The IdP's own pages (login, step-up) keep their fixed look.

## Not done yet

Self-service recovery without staff when every code is lost too, enrollment links, email verification and password reset (tables exist), Google login, API keys, `prompt=login` and `max_age` (documented in `/docs` but not implemented), SCIM (never).
