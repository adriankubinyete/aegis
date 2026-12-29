import { expect, test } from "bun:test";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { logFiles, readLogs, SCAN_MAX } from "../src/observability/log-reader";

const line = (n: number, level = 30, extra: Record<string, unknown> = {}) => `${JSON.stringify({ level, n, msg: "x", ...extra })}\n`;
const dir = (files: Record<string, string>) => {
  const d = mkdtempSync(join(tmpdir(), "aegis-logs-"));
  for (const [name, body] of Object.entries(files)) writeFileSync(join(d, name), body);
  return d;
};
const all = async (d: string, q: Parameters<typeof readLogs>[1]) => {
  const out: unknown[] = [];
  let cursor: string | undefined;
  do {
    const p = await readLogs(d, { ...q, cursor });
    out.push(...p.items.map((r) => r.n));
    cursor = p.nextCursor ?? undefined;
  } while (cursor);
  return out;
};

test("newest file first, rolls in numeric order; other files ignored", async () => {
  const d = dir({ "aegis.2026-12-21.1.log": "", "aegis.2026-12-22.9.log": "", "aegis.2026-12-22.10.log": "", "other.log": "" });
  expect(await logFiles(d)).toEqual(["aegis.2026-12-22.10.log", "aegis.2026-12-22.9.log", "aegis.2026-12-21.1.log"]);
});

test("pages newest first across files, by level and request id prefix", async () => {
  const d = dir({
    "aegis.2026-12-21.1.log": line(1) + line(2, 50, { reqId: "abcdef1234" }),
    "aegis.2026-12-22.1.log": line(3, 20) + line(4) + line(5, 40),
  });
  expect(await all(d, { level: "info", limit: 2 })).toEqual([5, 4, 2, 1]);
  expect(await all(d, { level: "debug", limit: 1 })).toEqual([5, 4, 3, 2, 1]);
  expect(await all(d, { level: "warn", limit: 10 })).toEqual([5, 2]);
  expect(await all(d, { level: "trace", reqId: "abcdef12", limit: 10 })).toEqual([2]);
});

test("text and status class, in every file", async () => {
  const http = (route: string, status: number, reqId: string) => ({ msg: "request", method: "GET", route, status, reqId });
  const d = dir({
    "aegis.2026-12-21.1.log":
      line(1, 30, http("/admin/apps", 200, "abc1")) + line(2, 50, { msg: "unhandled", err: { message: "No Column" } }),
    "aegis.2026-12-22.1.log": line(3, 40, http("/admin/users", 404, "def2")) + line(4, 50, http("/admin/apps", 503, "abd3")),
  });
  const find = (q: Partial<Parameters<typeof readLogs>[1]>) => all(d, { level: "info", limit: 10, ...q });
  expect(await find({ q: "get /ADMIN/apps" })).toEqual([4, 1]);
  expect(await find({ q: "no column" })).toEqual([2]);
  expect(await find({ q: "ab" })).toEqual([4, 1]);
  expect(await find({ q: "bc1" })).toEqual([]); // the id only by its start
  expect(await find({ status: "5xx" })).toEqual([4]);
  expect(await find({ status: "2xx", q: "apps" })).toEqual([1]);
});

test("each line names its file, whatever the line itself says", async () => {
  const d = dir({ "aegis.2026-12-21.1.log": line(1, 30, { logFile: "forged" }), "aegis.2026-12-22.1.log": line(2) + line(3) });
  const p = await readLogs(d, { level: "info", limit: 10 });
  expect(p.items.map((r) => r.logFile)).toEqual(["aegis.2026-12-22.1.log", "aegis.2026-12-22.1.log", "aegis.2026-12-21.1.log"]);
});

test("a multibyte character across chunks, a half-written last line", async () => {
  const big = "é".repeat(40_000); // 80 KB: crosses the 64 KB chunk
  const d = dir({ "aegis.2026-12-22.1.log": line(1, 30, { big }) + line(2) + '{"level":30,"n":3' });
  const p = await readLogs(d, { level: "info", limit: 10 });
  expect(p.items.map((r) => r.n)).toEqual([2, 1]);
  expect(p.items[1]?.big).toBe(big);
});

test("a forged cursor reads nothing outside the folder; a deleted file goes on with the next older one", async () => {
  const d = dir({ "aegis.2026-12-20.1.log": line(1), "aegis.2026-12-22.1.log": line(2) });
  expect((await readLogs(d, { level: "info", limit: 10, cursor: "../../etc/passwd:100" })).items).toEqual([]);
  expect((await readLogs(d, { level: "info", limit: 10, cursor: "aegis.2026-12-21.1.log:5" })).items.map((r) => r.n)).toEqual([1]);
  expect((await readLogs(d, { level: "info", limit: 10, cursor: "nonsense" })).items.map((r) => r.n)).toEqual([2, 1]);
});

test("a filter that matches little stops at the scan limit and hands back a cursor", async () => {
  const filler = line(0, 20, { pad: "x".repeat(1000) }).repeat(Math.ceil((SCAN_MAX * 1.5) / 1030));
  const d = dir({ "aegis.2026-12-22.1.log": line(1, 50) + filler });
  const first = await readLogs(d, { level: "error", limit: 10 });
  expect(first.items).toEqual([]);
  expect(first.nextCursor).not.toBeNull();
  expect(first.scanned).toBeLessThanOrEqual(SCAN_MAX + 64 * 1024);
  expect(await all(d, { level: "error", limit: 10 })).toEqual([1]);
});
