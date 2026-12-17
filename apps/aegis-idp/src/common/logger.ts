import { accessSync, constants, mkdirSync, readdirSync } from "node:fs";
import { join } from "node:path";
import pino from "pino";
import pinoRoll from "pino-roll";
import type { Env } from "../env";
import { consoleStream } from "./log-format";

/** Never logged in clear, on any stream. `*.x` is one level deep: `{ body: { password } }`. */
export const REDACT = [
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

/**
 * A failed file write (disk full, volume gone) must not take the IdP down: an `error` event with no listener throws.
 * Reports the first one; stdout keeps every line.
 */
export function watchFileErrors(stream: { on(event: "error", fn: (e: Error) => void): unknown }, report: (e: Error) => void) {
  let reported = false;
  stream.on("error", (e) => {
    if (reported) return;
    reported = true;
    report(e);
  });
}

/** Why no log file can be written there, or null. A volume left by an older image belongs to root, and this process does not. */
export function unwritable(dir: string): string | null {
  try {
    mkdirSync(dir, { recursive: true });
    accessSync(dir, constants.W_OK);
    for (const f of readdirSync(dir)) if (/^aegis\..*\.log$/.test(f)) accessSync(join(dir, f), constants.W_OK);
    return null;
  } catch (e) {
    return (e as Error).message;
  }
}

type Level = Env["LOG_LEVEL"];
const ORDER: Level[] = ["trace", "debug", "info", "warn", "error", "fatal", "silent"];
const mostVerbose = (levels: Level[]) => levels.reduce((a, b) => (ORDER.indexOf(a) <= ORDER.indexOf(b) ? a : b));

/**
 * The IdP logger. Readable lines on stdout (CONSOLE_LOG_LEVEL) and pino JSON lines in a file rotated by day
 * and optionally by size (LOG_LEVEL, LOG_DIR, LOG_RETENTION_DAYS, LOG_MAX_SIZE; LOG_FILE=false turns it off).
 * Every stream runs in this process: no pino transports (worker threads are fragile on Bun).
 * Tests pass `logStream` and get the raw JSON only.
 */
export async function createLogger(
  env: Env,
  opts: { logStream?: { write(line: string): void }; out?: { write(s: string): void } } = {},
): Promise<pino.Logger> {
  const options = { redact: { paths: REDACT, censor: "[redacted]" } };
  if (opts.logStream) return pino({ ...options, level: env.LOG_LEVEL }, opts.logStream);

  const streams: pino.StreamEntry[] = [
    { level: env.CONSOLE_LOG_LEVEL as pino.Level, stream: consoleStream({ color: !process.env.NO_COLOR, out: opts.out }) },
  ];
  const wanted = env.LOG_FILE && env.LOG_LEVEL !== "silent";
  const refused = wanted ? unwritable(env.LOG_DIR) : null;
  if (refused) process.stderr.write(`log file unavailable, console only: ${refused}\n`);
  if (wanted && !refused) {
    const file = await pinoRoll({
      file: join(env.LOG_DIR, "aegis"),
      extension: ".log",
      frequency: "daily",
      dateFormat: "yyyy-MM-dd",
      size: env.LOG_MAX_SIZE,
      // removeOtherLogFiles: count every aegis.*.log in the dir, not only this process's files, so a restart
      // (every deploy) does not leave old files behind forever. Checked at each rotation.
      limit: { count: Math.max(1, env.LOG_RETENTION_DAYS - 1), removeOtherLogFiles: true }, // count excludes the file being written
      mkdir: true,
    });
    watchFileErrors(file as unknown as NodeJS.EventEmitter, (e) =>
      process.stderr.write(`log file unavailable, console only from now on: ${e.message}\n`),
    );
    // the file stream is async: write what is buffered before the process ends (SIGTERM on every deploy)
    process.once("exit", () => {
      try {
        (file as unknown as { flushSync?: () => void }).flushSync?.();
      } catch {} // the file broke after the start: already reported, and stdout has every line
    });
    streams.push({ level: env.LOG_LEVEL as pino.Level, stream: file });
  }
  const level = mostVerbose(env.LOG_FILE ? [env.CONSOLE_LOG_LEVEL, env.LOG_LEVEL] : [env.CONSOLE_LOG_LEVEL]);
  return pino({ ...options, level }, pino.multistream(streams));
}
