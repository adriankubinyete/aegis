// The console's log page: the JSON lines pino-roll writes to LOG_DIR (aegis.YYYY-MM-DD.N.log), newest first.
// The files are read from the end in fixed chunks, so a page costs what it scans, never the whole file.
import { open, readdir } from "node:fs/promises";
import { join } from "node:path";

const FILE = /^aegis\.(\d{4}-\d{2}-\d{2})\.(\d+)\.log$/;
const CHUNK = 64 * 1024;
/** bytes read per request at most: a filter that matches little stops here and hands back a cursor */
export const SCAN_MAX = 5 * 1024 * 1024;
const LEVEL = { trace: 10, debug: 20, info: 30, warn: 40, error: 50, fatal: 60 } as const;
export type LogLevel = keyof typeof LEVEL;

/** the first digit of an HTTP status: only the request lines have one */
export const STATUS_CLASS = ["2xx", "3xx", "4xx", "5xx"] as const;

export type LogQuery = {
  level: LogLevel;
  reqId?: string;
  q?: string;
  status?: (typeof STATUS_CLASS)[number];
  limit: number;
  cursor?: string;
};
export type LogPage = { items: Record<string, unknown>[]; nextCursor: string | null; scanned: number };

/** newest first: by date, then by the roll number (numeric: .10 after .9) */
export async function logFiles(dir: string): Promise<string[]> {
  const names = (await readdir(dir)).flatMap((n) => {
    const m = FILE.exec(n);
    return m ? [{ n, date: m[1] ?? "", seq: Number(m[2]) }] : [];
  });
  return names.sort((a, b) => b.date.localeCompare(a.date) || b.seq - a.seq).map((x) => x.n);
}

// cursor: "<file>:<byte offset>", where the next (older) line ends. Untrusted: the file must be one of the listing.
const parseCursor = (c: string | undefined, files: string[]): { i: number; end: number | null } => {
  const m = c ? /^(.+):(\d+)$/.exec(c) : null;
  if (!m) return { i: 0, end: null };
  const i = files.indexOf(m[1] ?? "");
  // a file retention deleted: go on with the next older one there is (the names sort by date)
  if (i < 0) return { i: files.findIndex((f) => f < (m[1] ?? "")), end: null };
  return { i, end: Number(m[2]) };
};

/** `q` is in the message, in "GET /route", in the error's message, or starts the request id. Case does not matter. */
function hasText(r: Record<string, unknown>, q: string) {
  const text = q.toLowerCase();
  const err = r.err as { message?: unknown } | null | undefined;
  return (
    String(r.reqId ?? "")
      .toLowerCase()
      .startsWith(text) ||
    [r.msg, r.route && `${r.method} ${r.route}`, err?.message].some((v) => typeof v === "string" && v.toLowerCase().includes(text))
  );
}

const matches = (r: Record<string, unknown>, q: LogQuery) =>
  typeof r.level === "number" &&
  r.level >= LEVEL[q.level] &&
  (!q.reqId || (typeof r.reqId === "string" && r.reqId.startsWith(q.reqId))) &&
  (!q.status || (typeof r.status === "number" && Math.floor(r.status / 100) === Number(q.status[0]))) &&
  (!q.q || hasText(r, q.q));

type Scan = { items: Record<string, unknown>[]; scanned: number };

/**
 * Reads one file backwards from `end`, adding matches to `out`. Returns where to go on in this file (a cursor) when
 * the page filled or the scan limit was reached, else null (the file is done).
 */
async function scanFile(path: string, name: string, end: number | null, q: LogQuery, out: Scan): Promise<string | null> {
  const fh = await open(path, "r");
  try {
    let pos = Math.min(end ?? Number.POSITIVE_INFINITY, (await fh.stat()).size);
    let tail = Buffer.alloc(0); // the start of a line whose beginning is in an earlier chunk
    while (pos > 0) {
      if (out.items.length >= q.limit || out.scanned >= SCAN_MAX) return `${name}:${pos + tail.length}`;
      const size = Math.min(CHUNK, pos);
      const buf = Buffer.alloc(size);
      await fh.read(buf, 0, size, pos - size);
      pos -= size;
      out.scanned += size;
      const data = Buffer.concat([buf, tail]);
      // split on the newline byte, never on decoded text: a multibyte character can sit across two chunks
      let lineEnd = data.length;
      for (let nl = data.lastIndexOf(0x0a); nl >= 0; nl = nl > 0 ? data.lastIndexOf(0x0a, nl - 1) : -1) {
        take(data.subarray(nl + 1, lineEnd), name, q, out.items);
        lineEnd = nl;
        if (out.items.length >= q.limit) return `${name}:${pos + nl}`;
      }
      tail = data.subarray(0, lineEnd);
    }
    take(tail, name, q, out.items); // the file's first line
    return null;
  } finally {
    await fh.close();
  }
}

/** One page of log records, newest first, at or above `level`. `reqId` matches a prefix (the console shows 8 characters). */
export async function readLogs(dir: string, q: LogQuery): Promise<LogPage> {
  const files = await logFiles(dir);
  const start = parseCursor(q.cursor, files);
  const out: Scan = { items: [], scanned: 0 };
  if (start.i < 0) return { ...out, nextCursor: null };
  for (let i = start.i; i < files.length; i++) {
    const name = files[i] ?? "";
    const next = await scanFile(join(dir, name), name, i === start.i ? start.end : null, q, out);
    if (next) return { ...out, nextCursor: next };
    // the page filled on a file's first line: go on from the next older file
    if (out.items.length >= q.limit) return { ...out, nextCursor: files[i + 1] ? `${files[i + 1]}:${Number.MAX_SAFE_INTEGER}` : null };
  }
  return { ...out, nextCursor: null };
}

/** Adds the line when it matches, with the name of its file in `logFile` (set last: a line cannot claim another file). */
function take(line: Buffer, name: string, q: LogQuery, items: Record<string, unknown>[]) {
  if (!line.length) return;
  try {
    const r = JSON.parse(line.toString("utf8")) as Record<string, unknown>;
    if (r && typeof r === "object" && matches(r, q)) items.push({ ...r, logFile: name });
  } catch {} // the line being written right now, or a broken one: skipped
}
