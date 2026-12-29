type Row = Record<string, unknown>;

/** The same line of the file, also when it came in another answer (lines have no id). */
export const sameLine = (a: Row, b: Row) =>
  a.time === b.time && a.msg === b.msg && a.reqId === b.reqId && a.route === b.route && a.logFile === b.logFile;

/** What went wrong, in the line itself or, for a request that answered 500, in the line that request wrote about it. */
export const errorOf = (r: Row, request: Row[]) => (r.err ?? request.find((x) => x.err)?.err) as Row | undefined;

/**
 * The text that finds the same error again (`q`, at most 100 characters). The last line of the message: Prisma puts the
 * call and the code around it first, and what went wrong at the end.
 */
export function errorQuery(message: unknown): string | null {
  if (typeof message !== "string") return null;
  const last = message
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean)
    .at(-1);
  const q = last?.slice(0, 100).trim() ?? "";
  return q.length >= 3 ? q : null;
}

/** The cursor that starts the reading at this line's own file: an old line is found without reading the newer files. */
export const fromFile = (r: Row) => (typeof r.logFile === "string" ? `${r.logFile}:${Number.MAX_SAFE_INTEGER}` : undefined);
