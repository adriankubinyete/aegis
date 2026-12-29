// Server-side paging for every list that grows with use: by default keyset ("after the last row I saw"), so a
// row added or removed between two pages neither repeats nor skips one. The cursor is opaque to clients. The console
// asks for numbered pages, by offset.
import { z } from "zod";
import { badRequest } from "./errors";

export const PAGE_MAX = 200;

/** limit (1..200, default 50), cursor (from the last page's nextCursor), q (search, at most 100 chars) */
export const pageQuery = z.object({
  limit: z.coerce.number().int().min(1).max(PAGE_MAX).default(50),
  cursor: z.string().max(300).optional().describe("nextCursor of the previous page"),
  offset: z.coerce
    .number()
    .int()
    .min(0)
    .max(1_000_000)
    .optional()
    .describe("rows to skip, for numbered pages (page n = offset (n-1)*limit); with it, cursor is ignored"),
  q: z.string().trim().max(100).optional().describe("search"),
});
export type PageQuery = z.infer<typeof pageQuery>;

export const pageOf = <T extends z.ZodType>(item: T) =>
  z.object({
    items: z.array(item),
    nextCursor: z.string().nullable().describe("pass it as cursor for the next page; null = no more"),
    total: z.number().int().describe("rows matching the filters, all pages"),
  });

const cursorShape = z.tuple([z.string().max(200), z.string().uuid()]);

/** [sort value, id] -> an opaque string */
export const encodeCursor = (key: string, id: string) => Buffer.from(JSON.stringify([key, id])).toString("base64url");
/** the opaque string -> [sort value, id]; anything else is a 400 (a client cannot forge a query with it) */
export function decodeCursor(c: string): [string, string] {
  try {
    const parsed = cursorShape.safeParse(JSON.parse(Buffer.from(c, "base64url").toString("utf8")));
    if (parsed.success) return parsed.data;
  } catch {}
  throw badRequest("Invalid cursor");
}

/**
 * The Prisma where fragment for "after the cursor" in (field, id) order. `parse` turns the stored key back into the
 * field's type (a Date for timestamps).
 */
export function afterCursor(field: string, dir: "asc" | "desc", cursor: string | undefined, parse: (k: string) => unknown = (k) => k) {
  if (!cursor) return {};
  const [k, id] = decodeCursor(cursor);
  const v = parse(k);
  const op = dir === "asc" ? "gt" : "lt";
  return { OR: [{ [field]: { [op]: v } }, { [field]: v, id: { [op]: id } }] };
}
export const orderOf = (field: string, dir: "asc" | "desc") => [{ [field]: dir }, { id: dir }];

/** Rows fetched with take = limit + 1 -> the page and the next cursor (from the last row kept). */
export function toPage<T extends { id: string }>(rows: T[], limit: number, keyOf: (row: T) => string, total: number) {
  const items = rows.slice(0, limit);
  const last = items.at(-1);
  return { items, nextCursor: rows.length > limit && last ? encodeCursor(keyOf(last), last.id) : null, total };
}

/** `sort` (one of the list's fields) and `dir`; unknown fields are a 400 */
export const sortQuery = <F extends readonly [string, ...string[]]>(fields: F, def: F[number], defDir: "asc" | "desc") =>
  z.object({
    sort: z
      .enum(fields)
      .default(def as never)
      .describe("field to sort by"),
    dir: z.enum(["asc", "desc"]).default(defDir).describe("sort direction"),
  });
export type Sort = { sort: string; dir: "asc" | "desc" };

/**
 * Keyset paging in the chosen order: where (after the cursor), orderBy, and the cursor key of a row. Dates travel as
 * ISO strings in the cursor.
 */
export function sorted(s: Sort, cursor: string | undefined, dateFields: readonly string[] = ["createdAt"]) {
  const parse = dateFields.includes(s.sort) ? (k: string) => new Date(k) : (k: string) => k;
  return {
    after: afterCursor(s.sort, s.dir, cursor, parse),
    orderBy: orderOf(s.sort, s.dir),
    key: (row: object) => {
      const v = (row as Record<string, unknown>)[s.sort];
      return v instanceof Date ? v.toISOString() : String(v);
    },
  };
}

/** the cursor to page after, unless the page is asked by number (offset) */
export const cursorOf = (page: { cursor?: string; offset?: number }) => (page.offset === undefined ? page.cursor : undefined);
