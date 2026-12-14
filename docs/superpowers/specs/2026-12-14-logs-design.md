# IdP logs: readable console, JSON file with rotation, namespaces

Status: design, waiting for approval. 2026-12-14.

## Why

The IdP runs on Dokploy. Today it writes raw pino JSON to stdout, so the Dokploy log page is hard to read (see the "Server listening" line repeated once per network interface). The goal: open the Dokploy log page and read what happened, by level and by area, and follow one request. A file on disk keeps the full detail in a format that tools parse.

## Goals

- Console (stdout), in every environment, production included: one readable line per event, colored level, namespace, short request id in gray.
- File: JSON lines (pino native), rotated by day, with an optional size limit, and old files deleted.
- Separate levels for console and file.
- Namespaces: every log line says which area wrote it.
- The redaction we have today (authorization, cookies, passwords, tokens, codes, secrets) applies to both outputs.

## Non-goals

- No log shipping (Loki, Datadog...). The JSON file and stdout are enough for now.
- No log level change at runtime, no in-memory buffer (sora-bot has them for bot commands that do not exist here).
- No separate error-only file: `grep '"level":50'` on the JSON file does it.
- No `level=` marker on console lines for the Dokploy badge (decided: clean line).

## Anti-goals

- Request bodies, query strings or secrets in any output.
- Worker threads for logging (pino transports): fragile on Bun.
- A console line that wraps into a JSON block: in Dokploy each line gets its own badge and becomes noise.

## Findings that shaped this

- Dokploy log viewer (`components/dashboard/docker/logs/` in Dokploy/dokploy): renders ANSI colors (`fancy-ansi`), shows the Docker timestamp in its own column, has a text search. Its level badge is exact only for JSON or `level=x`; for plain text it guesses from words (a warn line with "failed" shows as error). Accepted: the colored level in our line is the source of truth.
- Spike (throwaway, scratchpad): pino 10.4 + `pino.multistream` + `pino-roll` 4 as an in-process stream works on Bun/Windows; size rotation works; redaction applies to every stream; pino's error serializer already prints `caused by`.
- sora-bot (`src/utils/logging.ts`) is the reference for the look and the env names. It uses winston, which does not plug into Fastify.

## Approaches

|                | Approach                                             | Trade-off                                                                                                                         |
| -------------- | ---------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| A              | pino + pino-pretty + pino-roll                       | almost no own code; pino-pretty layout, closer to `[time] INFO (ns): msg` with fields on extra lines                              |
| **B (picked)** | pino + own console formatter (~60 lines) + pino-roll | full control of the look; the hard part (rotation, retention) stays in a maintained lib                                           |
| C              | replace with winston like sora-bot                   | rejected: Fastify expects a pino-compatible logger; we would rewrite redaction and request logging for a look we can have on pino |

## Decisions

- **Console line** (all environments):

  ```
  14:02:11 info  [http]  req=3f9a12bc GET /authorize 302 12ms
  14:02:12 warn  [mail]  req=7c01d9e2 invitation email failed  err="connect ECONNREFUSED"
  14:02:13 error [http]  req=a91b0c44 unhandled error
    TypeError: Cannot read properties of undefined
        at ...
    caused by: ...
  ```

  - time `HH:MM:SS` in gray (Dokploy shows the date; local terminals need the time);
  - level padded to 5, colored: trace gray, debug blue, info green, warn yellow, error/fatal red;
  - `[ns]` in cyan, padded to align the column;
  - `req=` + first 8 characters of the request id, gray, on every line written inside a request; lines outside a request have none. The full id stays in the file and in error responses (`requestId`), so its first 8 characters find the lines in the Dokploy search;
  - extra fields on the same line, gray, `key=value` (strings as is, objects as compact JSON);
  - errors: the stack, indented, on the next lines, with the `cause` / `AggregateError` chain (sora-bot `formatErrorChain` idea).
- **Namespaces**: pino child loggers, field `ns`, dotted names (`http`, `auth.login`, `redis`, `mail`, `boot`). A line with no namespace shows `[app]`.
- **Startup**: one "listening" line with the port, not one per interface.
- **File**: `logs/aegis.<yyyy-MM-dd>.<n>.log` under the IdP working dir, JSON lines exactly as pino writes them, through `pino-roll` (daily, optional size).
- **Env** (sora-bot names):
  - `LOG_LEVEL` (default `debug`): what goes to the file;
  - `CONSOLE_LOG_LEVEL` (default `info`): what goes to stdout;
  - `LOG_RETENTION_DAYS` (default `14`): how many files `pino-roll` keeps;
  - `LOG_MAX_SIZE` (optional, e.g. `20m`): also rotate early by size;
  - `LOG_FILE` (default on; `false` turns the file off).
- **Docker**: a named volume for `/app/apps/aegis-idp/logs` in `docker-compose.yml` (Dokploy wipes bind mounts inside the project dir on deploy: sora-bot learned this). The container runs as root, so no `chown` step.
- **Tests**: keep the `logStream` option of `buildApp` (tests read JSON lines from it); tests write no file.

## Left to the builder

- Where the logger module lives (likely `src/common/logger.ts`) and how `buildApp` gets it (Fastify `loggerInstance`).
- The exact namespace for each existing call site (`observability/index.ts`, `common/errors.ts`, `invitations/routes.ts`, the Redis handlers in `app.ts`, `bootstrap.ts`).
- Retention: `pino-roll` counts files, not days. With size rotation on, `LOG_RETENTION_DAYS` is a file count; document it.
- Colors off when stdout is not a TTY? No: Dokploy is not a TTY and renders colors. Honor `NO_COLOR` only.
- Update `docs/operations.md` (Observability) and `.env.example`.
