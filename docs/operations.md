# Operations

Running Aegis in production: deploy, observability and known limits. Back to the [README](../README.md).

## Configuration

Development uses one file, `.env` at the root of the repository (`bun quickstart` creates it). In production, set the variables in Dokploy. `.env.example` explains each one at length.

| Variable                                   |    Required    | What it is                                                                                                      |
| ------------------------------------------ | :------------: | --------------------------------------------------------------------------------------------------------------- |
| `DATABASE_URL`                             | one of the two | Your own PostgreSQL. Development uses this one                                                                  |
| `AEGIS_DB_PASSWORD`                        | one of the two | Production only: the compose file runs a PostgreSQL with this password (letters and digits, fixed once created) |
| `KEY_ENCRYPTION_KEY`                       |      yes       | Encrypts the signing keys and the authenticator secrets (32 bytes, base64)                                      |
| `ISSUER`                                   |      yes       | Public URL of Aegis, such as `https://auth.example.com`                                                         |
| `METRICS_TOKEN`                            | in production  | Bearer token of `/metrics`                                                                                      |
| `CONSOLE_URL`, `API_URL`                   |                | Own addresses for the console and the API, both or none. Empty: everything on `ISSUER`                          |
| `SEED_OWNER_LOGIN`, `SEED_OWNER_PASSWORD`  |                | First account, with full access, created at the first boot. In production: 12+ characters                       |
| `STAFF_ALLOWED_IPS`                        |                | Addresses and ranges from where people with access to Aegis may use the console. Empty: anywhere                |
| `WEBAUTHN_RP_ID`                           |                | Domain of the passkeys. Default: the host of `ISSUER`                                                           |
| `WEBAUTHN_ORIGINS`                         |                | Origins that may use passkeys, comma separated. Default: the one of `ISSUER`                                    |
| `SERVICE_NAME`                             |                | Name in the authenticator app and in the passkey. Default: `Aegis Identity Provider`                            |
| `HELP_URL`, `PRIVACY_URL`                  |                | Links under the sign-in pages (`https://`). Empty: the link does not show                                       |
| `SMTP_HOST`, `MAIL_FROM`                   |                | Invitation, activation, password and new access emails. Without them, the console shows the link                |
| `SMTP_PORT`                                |                | Default 587 (STARTTLS). Use 465 for direct TLS. In production TLS is required                                   |
| `SMTP_USER`, `SMTP_PASSWORD`               |                | Sign-in to the SMTP server. For Gmail, use an app password                                                      |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` |                | [Sign-in with Google](#sign-in-with-google-optional)                                                            |
| `REDIS_URL`                                |                | Rate limit and read cache shared by replicas                                                                    |
| `TRUST_PROXY`                              |                | Number of proxies in front of Aegis (1 behind Dokploy). A wrong number puts the wrong IP in the history         |
| `CONSOLE_LOG_LEVEL`, `LOG_LEVEL`           |                | Log level on stdout (default `info`) and in the file (default `debug`)                                          |
| `LOG_RETENTION_DAYS`, `LOG_MAX_SIZE`       |                | Log files kept (default 14) and extra rotation by size (such as `20m`)                                          |
| `LOG_FILE`                                 |                | `false` turns the log file off                                                                                  |

## Deploy (Dokploy)

`docker-compose.yml` has `aegis-db` and `aegis-idp` (unique service names, all config from env, required vars fail fast; no DB port published; dev Postgres lives in `docker-compose.dev.yml`). The database is either the bundled one (`AEGIS_DB_PASSWORD`, letters and digits only: it goes in a URL) or your own (`DATABASE_URL`, e.g. `postgresql://user:pass@host:5432/aegis?sslmode=require`; then `aegis-db` does not start). Set one of them, and `ISSUER`, `KEY_ENCRYPTION_KEY`, `METRICS_TOKEN`, `SEED_OWNER_*` (first boot), `TRUST_PROXY=1` (hops) is preset; the compose file publishes no ports, so route the domain to `aegis-idp:3000`. The container runs `prisma migrate deploy` then the TS source. Backups: "Backup and restore", below.

The container runs as the user `bun`, not root. A log volume made by an older image belongs to root: remove it, or run `chown` on it once. Until then Aegis logs to the console only, and says so at the start.

## Releases

`main` is what runs in production, and only a tag deploys it. The version is one for the whole system (root `package.json`, mirrored in every package).

1. Merge `dev` into `main` (pull request).
2. On `main`: `bun run release` (preview: `bun run release:dry`). It bumps the version from the commits since the last tag, writes `CHANGELOG.md`, commits and tags `vX.Y.Z`. Below `1.0.0`, `fix` and `feat` bump the patch and a breaking change bumps the minor; to choose the number: `bun run release --release-as 0.5.0`.
3. `git push --follow-tags origin main`.
4. Bring `dev` up to `main`: `git checkout dev && git merge --ff-only main && git push`.

The tag starts three things:

- **Dokploy** deploys it: in the compose service, General, GitHub provider, set the trigger type to the tag ("On Tag"), not to a push. If the compose service has no such option, turn Autodeploy off and deploy by hand or through `POST /api/compose.deploy`.
- **GitHub** makes a Release (`.github/workflows/release.yml`) with that version's section of `CHANGELOG.md`, marked pre-release when the version has a `-` (`--prerelease alpha`).
- **npm** gets `packages/sdk` as `@pvx/aegis` (job `npm` of the same workflow, dist-tag `next` for a pre-release). It uses the Trusted Publisher of the package on npmjs.com (repository `adriankubinyete/aegis`, workflow `release.yml`, `npm publish` allowed). If it fails: `cd packages/sdk && npm publish`.

Where the version shows: the console sidebar (under the user menu, for everyone), `GET /healthz` (`version`) and the OpenAPI document.

## Before the first deploy

Decide first, because it is hard to change later:

- **The domain** (`ISSUER`, `WEBAUTHN_RP_ID`). Passkeys are tied to it forever. Without `WEBAUTHN_RP_ID` it is the hostname of `ISSUER`; browsers show the domain when a passkey is used, so white label needs a neutral one.
- **The migrations.** There are two (`init` and `user_last_seen`). They can still become one; after the first deploy every change is a new migration.

Then, in this order:

1. Set the variables (above) and keep a copy of them outside the server ("Backup and restore", below).
2. Deploy with `STAFF_ALLOWED_IPS` empty. Sign in as `root`, then add a second factor in Segurança and keep the recovery codes. Nothing demands it, but without one the password alone opens the console.
3. Open your own user page, Activity tab, and check that the IP is yours. If it is a private one (`10.x`, `172.x`), fix `TRUST_PROXY`. Only then set `STAFF_ALLOWED_IPS`, if you want it.
4. Give full access to a second person with a real email (Aegis, Pessoas, "Administrador total"): `root` has none, so "forgot my password" does not work for it.
5. Send an invitation to check the email, and enroll a passkey on the final domain.
6. Google, if used: publish the consent screen and add the production redirect URI.

## Backup and restore

Two things bring Aegis back, and one without the other is useless. Keep them in different places, both outside the server:

- **The database**: accounts, organizations, applications, images, audit. Dokploy copies it on a schedule (below).
- **The variables** of the compose service, in the team's password manager: above all `KEY_ENCRYPTION_KEY`, which opens the signing keys, the authenticator apps, the webhook secrets and the email password. `ISSUER` and `WEBAUTHN_RP_ID` must also come back the same, or the passkeys stop working. Update the copy when a variable changes.

The log files are not in the backup.

### Automatic copy (Dokploy)

This is for the bundled database. With `DATABASE_URL`, the copies are the job of whoever runs that database.

1. Settings, S3 Destinations: add a private bucket that is not on this server. If your Dokploy offers encryption for the destination, turn it on and keep that key in the password manager too: without it the copies do not open.
2. The compose service, Backups, new backup: type PostgreSQL, service `aegis-db`, database `aegis`, user `aegis`, schedule `0 3 * * *`, keep the latest 30.
3. Run it once by hand and see the file in the bucket.
4. Settings, Notifications: turn on the database backup notice, so a failure does not go unseen.

What happens after the last copy is lost in a disaster: with one copy a day, up to a day.

### Check a copy

Once a month, and after the first one. Download the file and, on a computer with Docker and this repository:

```sh
read -rs BACKUP_KEY && export BACKUP_KEY   # paste the production KEY_ENCRYPTION_KEY from the password manager
bun run backup:check ~/Downloads/<file>.sql.gz
unset BACKUP_KEY
```

It restores the file in a temporary database, opens the signing key, the authenticator apps and the webhook secrets with that key, and shows how many users there are and the time of the last event. It does not touch production. The file has personal data: delete it afterwards. A file that ends in `.bin` was encrypted by Dokploy, and only a restore through Dokploy opens it.

### Restore from zero

1. In Dokploy, make the compose service again from this repository, on the version that was running or a newer one, with the variables from the password manager. Deploy. Aegis starts empty.
2. In a terminal on the server, stop Aegis and empty the database (**this erases what is in it**):

   ```sh
   docker ps --format '{{.Names}}' | grep aegis   # the names of the two containers
   docker stop <aegis-idp container>
   docker exec <aegis-db container> sh -c 'dropdb -U aegis --force aegis && createdb -U aegis aegis'
   ```

3. In the compose service, Backups, Restore: the destination, the newest file, service `aegis-db`, database `aegis`, user `aegis`. Without Dokploy, with the file on the server: `gunzip -c <file>.sql.gz | docker exec -i <aegis-db container> pg_restore -U aegis -d aegis -O --clean --if-exists`.
4. `docker start <aegis-idp container>`. It runs the migrations that are missing.
5. Point the domains (DNS and Dokploy, Domains) to the new server, if it changed.
6. Check: `GET /readyz` answers `ready`; sign in to the console with your second factor; sign in to one application. If only `signing_key` fails, `KEY_ENCRYPTION_KEY` is not the one of that database: fix the variable and deploy, do not make a new key.

An older copy also brings back what was undone after it: a removed access, a blocked account, an old password. Compare with what people remember of those hours. Webhooks that were waiting in the copy are sent again.

## Three addresses (optional)

| Address                  | Variable      | What it answers                                 |
| ------------------------ | ------------- | ----------------------------------------------- |
| `aegis.example.com`      | `CONSOLE_URL` | the console                                     |
| `auth.aegis.example.com` | `ISSUER`      | the sign-in pages, invitations, passwords, OIDC |
| `api.aegis.example.com`  | `API_URL`     | the console's API and `/v1`                     |

It is one container. Without the two variables everything stays on `ISSUER`. To switch:

1. DNS: point `aegis` and `api.aegis` to the same server as `auth.aegis`.
2. Dokploy, the same compose service, Domains: add both, to `aegis-idp`, port 3000, with HTTPS. Wait for the certificates.
3. Set `CONSOLE_URL=https://aegis.example.com` and `API_URL=https://api.aegis.example.com`, then deploy. Do not touch `ISSUER`, `WEBAUTHN_RP_ID` or `WEBAUTHN_ORIGINS`: the applications and the passkeys keep working.
4. Open the console at the new address. The old one (`auth.../console/...`) goes there by itself. The Google redirect URI does not change.

To go back, empty both variables and deploy. `/v1` also answers on `ISSUER`, so applications can change the address when it suits them; the token still comes from `ISSUER/token`. With three addresses, `POST /admin/session` (signing in with a password through the API) does not exist: people sign in on the sign-in pages, and servers use `/v1`. The three must be under one domain (`example.com`), because the browser sends the console's cookie to the API only then.

## Sign-in with Google (optional)

1. In the [Google Cloud console](https://console.cloud.google.com/), create a project. On the consent screen ("Google Auth Platform", then "Branding") set the name people will see when they sign in, choose the audience "External", and publish it: while it is in testing only the listed test users get in. The scopes are only `openid` and `email`.
2. Under "Clients", create an OAuth client of type "Web application" with the authorized redirect URI `<ISSUER>/login/google/callback` (development: `http://localhost:3000/login/google/callback`).
3. Set `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET`, then restart. Without them there is no button.

Google never creates an account. A person is found by the Google id; the first time, by email. The connection is automatic only when Google answers for the address (Gmail or Workspace) and the Aegis account proved it too, or has no password yet. Otherwise the password is asked once. A second factor is still asked, and Google does not count for `prompt=login`/`max_age`. Each application can hide the button. In development the browser comes back on `:3000`, not on the console's `:5173`.

## Observability

- Logs (pino, `src/common/logger.ts`) go to two places, each with its own level:
  - **Console (stdout, what Dokploy shows)**: one readable, colored line per event: `14:02:11 info  [http]   req=3f9a12bc GET /authorize 302 12ms  actorId=...`. Time, the first 8 characters of the request id, and extra fields are gray; `[ns]` is the area (`http`, `audit`, `boot`, `mail`, `oidc`, `google`, `webhooks`, `maintenance`, `readyz`, `redis`, `cache`, `passkeys`); errors print their stack (with `caused by`) on the next lines. `CONSOLE_LOG_LEVEL` (default `info`); `NO_COLOR` turns colors off.
  - **File**: pino JSON lines in `logs/aegis.<yyyy-MM-dd>.<n>.log` (under the IdP dir; in Docker the named volume `aegis-idp-logs`), rotated daily and, with `LOG_MAX_SIZE` (e.g. `20m`), by size. `LOG_LEVEL` (default `debug`), `LOG_RETENTION_DAYS` (default 14: the number of files kept, so fewer days when size rotation is on), `LOG_FILE=false` turns it off. Example: `grep '"level":50' logs/*.log` for errors, `grep <request id>` for one request.
  - **Console, Plataforma › Logs** (`logs:read`): the same file, newest first, by minimum level, status class and text (route, message, error, or the start of the request id: the 8 characters of the terminal work). `GET /admin/logs` reads at most 5 MB per call and gives a cursor to go on; it shows the instance that answered, and says so when `LOG_FILE=false`. Its own calls log at `debug`.
- One access line per request: request id, method, route **template**, status, duration, actor id, org id and, when it was refused, `error` (a code) and `reason` (the error message with emails masked, the paths of the invalid fields, or for an unknown route its path, with emails and long values masked). Its level says how bad it is: `error` for 5xx, `warn` for a refused request (also an `/authorize` that goes back to the application with an error), `info` for the rest, with `debug` for page assets and probes that worked (`/static`, `/console`, `/healthz`, `/readyz`, `/metrics`), so only the file has those. The full request id is in the file, in the `x-request-id` response header and in every error body (`requestId`): its first 8 characters find the console lines in the Dokploy search. Incoming `x-request-id` is kept only if it is short and clean. Authorization/cookies/passwords/tokens/codes/secrets are redacted on both outputs; no request bodies or query strings are logged.
- Each audit event also writes one `[audit]` line (`auth.login`, `org.create`...), with ids, and the IP of a sign-in: emails, names and user agents stay in the table. `*_failed` events are `warn`. At start, `[mail]` says `smtp ready`, why the SMTP sign-in failed, or that email is off; later it says when an email was sent or failed, and why a "forgot my password" request sent nothing.
- `GET /metrics` (bearer `METRICS_TOKEN`, or private network when unset; required in production): `http_request_duration_seconds` (5 ms to 5 s buckets), `http_requests_total{status_class,status}`, `aegis_logins_total{method,result}`, `aegis_tokens_issued_total`, `aegis_refresh_token_reuse_total`, `aegis_rate_limit_hits_total`, `aegis_passkey_ceremonies_total` (Phase 2), `aegis_authz_denied_total{rule}`, `aegis_db_query_duration_seconds`, `aegis_db_pool_connections`, `aegis_readiness{check}`, default process metrics. Percentiles come from `histogram_quantile`.
- `GET /healthz` (liveness, no deps) and `GET /readyz` (database, migrations applied, active signing key that `KEY_ENCRYPTION_KEY` opens; per-check status and latency). The image HEALTHCHECK uses `/readyz`.
- Business audit log is a DB table (`AuditEvent`), separate from logs. Who holds `audit:read` reads it in the console (Audit page) or with `GET /admin/audit`: every sign-in and failed one keeps its IP and user agent (the IP is right only with the right `TRUST_PROXY`), also shown in the Activity tab of the user page. Filters by organization, actor email, action prefix and dates; cursor pages of up to 200 (`{ items, nextCursor }`).
- Optional stack: `AEGIS_GRAFANA_PASSWORD=... docker compose -f docker-compose.observability.yml up -d` (Prometheus :9090, Grafana :3001, dashboard "Aegis Overview" provisioned, 3 alert rules in `observability/alerts.yml`: down/not-ready, 5xx rate, refresh-token reuse).

## Known limits

- Rate limiting is per instance (in memory) unless `REDIS_URL` is set: then the counters are shared by every replica. If Redis goes down, requests are let through (rate limiting off) and a warning is logged.
- Expired or ended sessions, codes, refresh tokens, password links and invitation links are deleted 30 days later, at start and every hour (`maintenance` in the log says how many). Expired WebAuthn challenges go when new ones are created. The audit and the invitations themselves are never deleted: the audit grows, so watch its size.
- `bun audit` reports 6 alerts (1 high, 5 moderate, on 2026-12-16) in indirect dependencies that wait for a fix upstream. Look again before the deploy.
- On a narrow screen (400 px) the tab bar of the detail pages is wider than the screen.
- dependency-cruiser does not support TypeScript 7.0 yet: `bun run lint:deps` says so at the end.
- The migration `20261219120000_access_groups` removes the Aegis organization and application: back up the database before the release that brings it. It stops, with nothing changed, if no platform owner is active (`P3018`). Then make one active in the database, run `bunx prisma migrate resolve --rolled-back 20261219120000_access_groups` in `apps/aegis-idp`, and deploy again.
- A user who lost every factor and every recovery code needs someone to reset them. If nobody with full access to Aegis can sign in, the escape hatch is SQL (then sign in with the password and enroll again): `DELETE FROM "PasskeyCredential" WHERE "userId" = (SELECT id FROM "User" WHERE email = '<email>'); DELETE FROM "TotpCredential" WHERE "userId" = (SELECT id FROM "User" WHERE email = '<email>'); DELETE FROM "RecoveryCode" WHERE "userId" = (SELECT id FROM "User" WHERE email = '<email>');`

## Local development notes

- Demo (throwaway database only: it enrolls a software passkey for the owner): with the IdP running, `bun examples/e2e.ts` registers an app + org + invited user, starts `demo-app-a`, and drives a real browser-style login.
- Management API auth: `POST /admin/session {email,password}` sets `__Host-aegis_sid` and returns `csrfToken`; send it as `x-csrf-token` on POST/PUT/PATCH/DELETE (the CSRF cookie is `__Host-aegis_csrf`). Don't send `content-type: application/json` on body-less requests.
- `__Host-` cookies require `Secure`; Chrome accepts them on `http://localhost`, Safari does not. Use Chrome (or https) for local browser logins.
