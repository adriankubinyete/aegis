<div align="center">

# Aegis

**The central identity provider for Falevox: one sign-in for every app, with access per organization.**

![runtime](https://img.shields.io/badge/runtime-Bun-f9f1e1?logo=bun&logoColor=black)
![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178c6?logo=typescript&logoColor=white)
![Fastify](https://img.shields.io/badge/Fastify-5-000000?logo=fastify&logoColor=white)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-17-4169e1?logo=postgresql&logoColor=white)
![OIDC](https://img.shields.io/badge/OpenID-Connect-f78c40?logo=openid&logoColor=white)
![lint](https://img.shields.io/badge/lint-Biome-60a5fa?logo=biome&logoColor=white)

</div>

---

## Features

- **OpenID Connect**: Authorization Code + PKCE, refresh tokens with rotation and reuse detection, discovery and JWKS. Any standard OIDC client works.
- **Multi-tenant**: users are global; access is per organization and per application, with roles and permissions (`<app>:<resource>:<action>`) in the token.
- **Second factors**: passkeys, authenticator apps and recovery codes. Apps and organizations can require MFA; an app can ask for a passkey (`acr_values`).
- **Delegation**: a client organization's admins manage their own members, within limits that the server enforces.
- **Invitations**: link by email (SMTP) or by hand, with a page to create the account or accept with an existing one.
- **Admin console** at `/console/`: organizations, apps, roles, users, audit log, health, two looks (`modern` and `cgit`) with custom colors.
- **Operations**: audit log, Prometheus metrics, health checks, JSON logs with secrets redacted, optional Redis for many replicas.

## How an app signs in

```mermaid
sequenceDiagram
  participant U as User
  participant A as Your app
  participant I as Aegis
  U->>A: opens the app
  A->>I: redirect to /authorize (PKCE)
  I->>U: login page, second factor if required
  I->>A: redirect back with a code
  A->>I: POST /token
  I->>A: access token (org, roles, permissions)
  A->>A: verifies the token with the JWKS
```

Your app never sees the password, and it checks tokens on its own: there is no call to Aegis per request.

## Quick start

> [!IMPORTANT]
> You need [Bun](https://bun.sh) ≥ 1.3 and a PostgreSQL you can reach (`docker compose -f docker-compose.dev.yml up -d` starts one on port 5433).

```bash
bun install
bun quickstart
```

`bun quickstart` can run again at any time: each step skips what is already done.

1. Creates `apps/aegis-idp/.env` from `.env.example`, with fresh keys. An existing `.env` is never touched.
2. Applies the database migrations.
3. Adds demo data: an organization, the `demo-a` app, and a member `jane@demo.test`.
4. Starts the IdP (`http://localhost:3000`) and the console (`http://localhost:5173/console/`).

Sign in to the console with `SEED_OWNER_EMAIL` / `SEED_OWNER_PASSWORD` from the `.env`. Platform owners need a second factor: the first sign-in asks you to set one up.

> [!TIP]
> Use Chrome for local logins: the session cookie has the `__Host-` prefix, which Safari refuses on `http://localhost`.

## Integrate an app

1. In the console, create the **application** (exact redirect URIs), its **permissions** and **roles**.
2. **Entitle** an organization to the app and give its members access, or **invite** people.
3. In your app, use any OIDC library (or [`@aegis/sdk`](packages/sdk), or plain `jose`) against `https://auth.aegis.falevox.com.br`.

Step by step, with code: [docs/integration-guide.md](docs/integration-guide.md). The API reference is served by the IdP at `/docs` (integration) and `/docs/admin` (management).

## Project layout

| Path                 | What it is                                                                            |
| -------------------- | ------------------------------------------------------------------------------------- |
| `apps/aegis-idp`     | The identity provider (Fastify, Prisma). Also serves the console and the login pages. |
| `apps/aegis-console` | The admin console (React, Vite, Tailwind).                                            |
| `packages/contracts` | API types, generated from the OpenAPI spec.                                           |
| `packages/sdk`       | A small OIDC helper for apps.                                                         |
| `examples/`          | Two demo apps and an end-to-end script.                                               |
| `docs/`              | Integration guide, architecture, security and operations.                             |

## Configuration

Set in `apps/aegis-idp/.env` (development) or in the deploy environment.

| Variable                                  |   Required    | Purpose                                                                |
| ----------------------------------------- | :-----------: | ---------------------------------------------------------------------- |
| `DATABASE_URL`                            |      ✅       | PostgreSQL connection                                                  |
| `KEY_ENCRYPTION_KEY`                      |      ✅       | Encrypts the signing keys and authenticator secrets (32 bytes, base64) |
| `ISSUER`                                  |               | Public URL of the IdP. Default: `https://auth.aegis.falevox.com.br`    |
| `METRICS_TOKEN`                           | in production | Bearer token for `/metrics`                                            |
| `WEBAUTHN_RP_ID`                          |               | Passkey domain. Default: the `ISSUER` host                             |
| `SEED_OWNER_EMAIL`, `SEED_OWNER_PASSWORD` |               | First platform owner, created on the first boot                        |
| `SMTP_URL`, `MAIL_FROM`                   |               | Email invitations. Without them, the console shows the link            |
| `REDIS_URL`                               |               | Rate limits and read cache shared by every replica                     |
| `TRUST_PROXY`                             |               | Number of proxies in front of the IdP (1 behind Dokploy)               |

## Scripts

Run them from the repository root.

| Command                     | What it does                                                            |
| --------------------------- | ----------------------------------------------------------------------- |
| `bun quickstart`            | Everything above, in one command                                        |
| `bun dev`                   | IdP and console together (`dev:idp`, `dev:console` for one)             |
| `bun run db:migrate`        | Applies new migrations                                                  |
| `bun run db:seed`           | Adds the demo data (skipped if present)                                 |
| `bun run db:reset`          | ⚠️ Deletes **all** data and reapplies the migrations (development only) |
| `bun run db:studio`         | Opens Prisma Studio to browse the data                                  |
| `bun run test`              | Runs every test (needs PostgreSQL)                                      |
| `bun run lint` / `lint:fix` | Biome: lint and format                                                  |
| `bun run lint:deps`         | Architecture rules between modules                                      |
| `bun run typecheck`         | TypeScript in every package                                             |
| `bun run build`             | Builds the console into `apps/aegis-console/dist`                       |
| `bun run generate`          | Regenerates `packages/contracts` from the API                           |
| `bun run e2e`               | End-to-end login with the demo app (throwaway database only)            |
| `bun run release`           | New version and changelog, from the commits                             |

A pre-commit hook runs lint, architecture rules, typecheck and the contracts check. There are no background workers: everything runs in the IdP process.

## Deploy

Dokploy deploys `main` with `docker-compose.yml` (IdP + PostgreSQL). Route the domain to `aegis-idp:3000`. Details: [docs/operations.md](docs/operations.md).

> [!WARNING]
> - Back up `KEY_ENCRYPTION_KEY` with the database. Without it, the stored keys cannot be read.
> - Set `WEBAUTHN_RP_ID` before the first passkey. Changing it later invalidates every passkey.

## Documentation

| Document                                       | Contents                                               |
| ---------------------------------------------- | ------------------------------------------------------ |
| [Integration guide](docs/integration-guide.md) | Connecting an app, token claims, what is not supported |
| [Architecture](docs/architecture.md)           | Modules, data model, delegation rules, cache, tooling  |
| [Security](docs/security.md)                   | Second factors, step-up, recovery, OIDC choices        |
| [Operations](docs/operations.md)               | Deploy, metrics, logs, audit, known limits             |

## Roadmap

- [x] OIDC with organizations, roles and permissions
- [x] Passkeys, authenticator apps, recovery codes
- [x] Admin console, audit log, invitations by email
- [ ] Password reset and email verification
- [ ] Cleanup of expired sessions and codes
- [ ] Sign in with Google
- [ ] `prompt=login` and `max_age`

## Contributing

Work on `dev` or a `feature/*` branch: every push to `main` deploys. Commits follow [Conventional Commits](https://www.conventionalcommits.org) in Portuguese; see [CLAUDE.md](CLAUDE.md) for the project rules.
