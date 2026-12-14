// Console side of the logs: one pino JSON record -> one readable line (the file keeps the JSON).
//   14:02:11 info  [http]   req=3f9a12bc GET /authorize 302 12ms  actorId=...
// Time, request id and extra fields are gray; the level is colored; the namespace is cyan.

const LEVELS: Record<number, { name: string; color: number }> = {
  10: { name: "trace", color: 90 },
  20: { name: "debug", color: 34 },
  30: { name: "info", color: 32 },
  40: { name: "warn", color: 33 },
  50: { name: "error", color: 31 },
  60: { name: "fatal", color: 31 },
};
const GRAY = 90,
  CYAN = 36;
/** Never printed as `key=value`: shown elsewhere in the line, or noise. */
const HIDDEN = new Set(["level", "time", "pid", "hostname", "ns", "reqId", "msg", "err"]);
/** The access line (`msg: "request"`) prints these as its message. */
const ACCESS = new Set(["method", "route", "status", "durationMs"]);

/** Escapes control characters (ESC, CR...) so logged text can neither inject colors nor fake lines; `\n` too when `oneLine`. */
// biome-ignore lint/suspicious/noControlCharactersInRegex: matching control characters is the point
const CONTROL = /[\x00-\x1f\x7f]/g;
// biome-ignore lint/suspicious/noControlCharactersInRegex: same, but keeps newlines (multi-line stacks)
const CONTROL_KEEP_NL = /[\x00-\x09\x0b-\x1f\x7f]/g;
// biome-ignore lint/suspicious/noControlCharactersInRegex: a string with control characters is quoted (JSON-escaped)
const NEEDS_QUOTES = /[\s"=\x00-\x1f\x7f]/;
const clean = (s: string, oneLine = true) =>
  s.replace(oneLine ? CONTROL : CONTROL_KEEP_NL, (c) => (c === "\n" ? "\\n" : `\\x${c.charCodeAt(0).toString(16).padStart(2, "0")}`));
const value = (v: unknown) =>
  typeof v === "string" ? (NEEDS_QUOTES.test(v) || v === "" ? JSON.stringify(v) : v) : clean(JSON.stringify(v) ?? String(v));
/** pino's err serializer output. The stack is printed on its own lines; `aggregateErrors` after it. */
type SerializedError = { stack?: unknown; aggregateErrors?: unknown; [k: string]: unknown };
const ERR_SHOWN = new Set(["type", "message", "stack", "aggregateErrors"]);

/** `err` as `key=value` fields, plus the stacks to print below the line (its own, then each `aggregateErrors`). */
function errorParts(err: unknown): { fields: string[]; below: string[] } {
  if (err === undefined) return { fields: [], below: [] };
  const e = err as SerializedError;
  if (typeof err !== "object" || err === null || typeof e.stack !== "string") return { fields: [`err=${value(err)}`], below: [] };
  const fields = Object.entries(e)
    .filter(([k, v]) => !ERR_SHOWN.has(k) && v !== undefined)
    .map(([k, v]) => `err.${clean(k)}=${value(v)}`);
  const subs = Array.isArray(e.aggregateErrors) ? e.aggregateErrors : [];
  return { fields, below: [e.stack, ...subs.map((s) => (typeof s?.stack === "string" ? s.stack : JSON.stringify(s)))] };
}

export function formatLine(r: Record<string, unknown>, opts: { color: boolean }): string {
  const paint = (code: number, s: string) => (opts.color ? `\x1b[${code}m${s}\x1b[0m` : s);
  const level = LEVELS[r.level as number] ?? { name: clean(String(r.level)), color: 0 };
  const time = new Date(typeof r.time === "number" ? r.time : Date.now()).toTimeString().slice(0, 8);
  const access = r.msg === "request" && typeof r.method === "string";
  const msg = clean(access ? `${r.method} ${r.route} ${r.status} ${Math.round(Number(r.durationMs))}ms` : String(r.msg ?? ""));
  const err = errorParts(r.err);
  const fields = Object.entries(r)
    .filter(([k, v]) => !HIDDEN.has(k) && v !== undefined && !(access && ACCESS.has(k)))
    .map(([k, v]) => `${clean(k)}=${value(v)}`)
    .concat(err.fields);
  const below = err.below;

  let line = `${paint(GRAY, time)} ${paint(level.color, level.name.padEnd(5))} ${paint(CYAN, `[${clean(String(r.ns ?? "app"))}]`.padEnd(8))}`;
  if (typeof r.reqId === "string") line += ` ${paint(GRAY, `req=${clean(r.reqId.slice(0, 8))}`)}`;
  line += ` ${msg}`;
  if (fields.length) line += `  ${paint(GRAY, fields.join(" "))}`;
  for (const text of below) line += `\n${clean(text, false).replace(/^/gm, "  ")}`;
  return line;
}

/** A pino destination that writes formatted lines; anything that is not JSON passes through as is. */
export function consoleStream(opts: { color: boolean; out?: { write(s: string): void } }) {
  const out = opts.out ?? process.stdout;
  return {
    write(line: string) {
      let record: unknown;
      try {
        record = JSON.parse(line);
      } catch {
        record = undefined;
      }
      if (typeof record !== "object" || record === null) return void out.write(line);
      let text: string;
      try {
        text = `${formatLine(record as Record<string, unknown>, { color: opts.color })}\n`;
      } catch {
        text = line; // a log call must never throw because of the console format
      }
      out.write(text);
    },
  };
}
