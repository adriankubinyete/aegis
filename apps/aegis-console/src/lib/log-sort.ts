import type { SortState } from "@/components/sort-head";

export type LogField = "time" | "reqId" | "status" | "ns" | "text" | "durationMs";
type Row = Record<string, unknown>;

/**
 * Orders the lines already loaded (the API reads the files newest first, and only that way). Lines without the value go
 * last in both directions; `text` is what the list shows as the message.
 */
export function sortLogs<T extends Row>(rows: T[], { sort, dir }: SortState<LogField>, text: (r: T) => string): T[] {
  // the API's own order, or its reverse: lines of the same millisecond stay in the order they were written
  if (sort === "time") return dir === "desc" ? rows : [...rows].reverse();
  const value = (r: T) => (sort === "text" ? text(r) : r[sort]);
  const sign = dir === "asc" ? 1 : -1;
  const has = (v: unknown) => (typeof v === "string" && v !== "") || typeof v === "number";
  return [...rows].sort((a, b) => {
    const [x, y] = [value(a), value(b)];
    if (!has(x) || !has(y)) return Number(has(y)) - Number(has(x));
    return sign * (typeof x === "number" && typeof y === "number" ? x - y : String(x).localeCompare(String(y)));
  });
}
