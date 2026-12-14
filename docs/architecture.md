# Architecture

How the IdP code is organized and which rules hold it together. Back to the [README](../README.md).

## Modules

Each module in `apps/aegis-idp/src/<module>`: `contract.ts` (the service interface, e.g. `PasskeysService`, plus public types and constants), `service.ts` (the one implementation, e.g. `PrismaPasskeysService implements PasskeysService`, logic + own Prisma access), `index.ts` (only public surface: contract + plugin), `routes.ts` (thin, depends on the interface), `schemas.ts` (Zod). `src/app.ts` is the composition root (plain constructor injection): the only place that names an implementation; `Services` is typed by the interfaces. Modules import each other only through `index.ts` and never touch another module's tables. Cross-cutting pieces live in `src/common` (request id, `requireAuth`, `requirePermission`, uniform errors) and `observability`.

**Read cache** (`src/common/cache.ts`, Redis when `REDIS_URL` is set, otherwise off): only hot, rarely written rows: applications (by id and `client_id`), the platform role behind the staff/MFA gates (positive answers only), and each user's factor counts (passkeys, authenticator app, recovery codes left). A key is read and invalidated only by the service that owns the table, right after the write (after the commit); every key also expires in 60 s. Never cached: sessions, refresh tokens and codes, WebAuthn challenges, TOTP and recovery-code use, token claims (roles/permissions), memberships, audit. If Redis fails, reads go to Postgres. The tests run every suite through a JSON-serializing in-memory cache, so a missed invalidation fails them.

Two deliberate details: `authorization/policy.ts` (`RulesPolicyService`) is pure and has no DB access, so `organizations` can use it without a module cycle; `management` holds the cross-module admin actions (suspensions revoke sessions and refresh families).

## Data model and rules

- DB enforces: one PLATFORM org (partial unique index); `Application.slug` immutable (trigger); AppAccess only for entitled apps, only for a member of the same org (composite FKs); a role holds only permissions of its own app, and AppAccess only roles of its own app. All covered by `test/db.test.ts`.
- Permission key `<app-slug>:<resource>:<action>`, derived from the immutable slug. Roles are per application, with a `delegable` flag.
- **Invitations**: the org page in the console (or `POST /admin/orgs/:id/invitations`) creates a 7-day, single-use link `ISSUER/invite#<token>`. With `SMTP_URL` + `MAIL_FROM` set it is emailed (plain text); otherwise, or if the send fails, the console shows the link once to send by hand. The token is in the URL fragment, so browsers never send it to the server or a proxy log. The `/invite` page creates the account (name + password) or, for an existing account, asks to sign in as the invited email (a session still waiting for its second factor does not count). Gmail: `SMTP_URL=smtp://user%40gmail.com:<app password>@smtp.gmail.com:587`, with an App Password, never the account password.
- Delegation (all in `PolicyService`, tested in `test/policy.test.ts`): platform OWNER/ADMIN manage any org, entitlements and the catalog (owner-level power in client orgs; inside the platform org their real role counts). Org OWNER: full control. Org ADMIN: invites MEMBERs only, suspends MEMBERs only, assigns only `delegable` roles of entitled apps, never touches OWNERs. Role assignment is checked on the diff, so an ADMIN cannot strip non-delegable roles either. Last-owner protection is race-safe (org row lock). Non-members get 404 on other tenants.
- Platform admins get no automatic access inside client apps: tokens depend only on `AppAccess`.
- Suspension: users (sessions + all refresh families), orgs (all families of the org), members (that user's families in that org). Sessions are user-level, so suspending an org revokes its refresh families and blocks `/authorize` for it rather than killing unrelated sessions. Refresh re-reads live state, so a suspension, removal or role change takes effect at the next refresh at the latest (access tokens live 5 min, `ACCESS_TOKEN_TTL`).

## Tooling

- Version: one SemVer for the whole system (root `package.json`), shown in `/healthz` and the OpenAPI `info.version`. `bun run release` bumps it from the Conventional Commits since the last tag, updates every `package.json` and `CHANGELOG.md`, commits and tags (`bun run release:dry` to preview). Optional: run it when you want a release, nothing runs it automatically.
- `bun run lint` (Biome: lint + format, cognitive complexity max 15 per function), `bun run lint:fix`.
- `bun run lint:deps` (dependency-cruiser, `.dependency-cruiser.cjs`): no runtime import cycles; a module imports another only through its `index.ts`; `common/` never reaches into modules; an `index.ts` never exports the implementation; only `src/app.ts` imports a `service.ts`/`policy.ts` from outside its module; services and contracts use other modules with type-only imports (dependency inversion).
- Pre-commit hook (Lefthook, `lefthook.yml`, installed by `bun install`): Biome on staged files (auto-fixed and re-staged), architecture rules, typecheck, contracts in sync. Tests run in CI (they need PostgreSQL). Skip once with `LEFTHOOK=0`.

## Console and generated contracts

`apps/aegis-console` (React + Vite + Tailwind, shadcn-style components) is built to `dist/` and served by the IdP at `/console/` (same origin, so the session cookie works). `packages/contracts` is **generated** from the OpenAPI spec: `bun run generate`; `bun run check:contracts` (CI and the console build) fails if it is out of sync. `docs/spikes.md` has the Phase 0 spikes (`apps/aegis-idp/spikes/`).

Console appearance (Appearance page, saved in the browser's localStorage only): a **style**, `modern` (default) or `cgit` (flat, monospace, striped tables, after phonevox/upload-only-api), and **colors**: a preset or 4 custom base colors, light/dark/system. `src/theme.ts` derives every color token from the 4 base colors and keeps text at WCAG 4.5:1 (`bun test` in the console checks every preset); components use only the tokens in `src/styles.css`. `public/theme-boot.js` paints the saved choice before React loads (external file: the CSP blocks inline scripts). The IdP's own pages (login, step-up) keep their fixed look.
