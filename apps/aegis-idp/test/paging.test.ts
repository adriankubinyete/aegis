import { expect, test } from "bun:test";
import { afterCursor, decodeCursor, encodeCursor, toPage } from "../src/common/paging";

const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;

test("cursor round trip; forged or broken cursors are refused", () => {
  const c = encodeCursor("acme", id(1));
  expect(decodeCursor(c)).toEqual(["acme", id(1)]);
  for (const bad of ["x", Buffer.from('["a","not-a-uuid"]').toString("base64url"), Buffer.from('{"a":1}').toString("base64url")])
    expect(() => decodeCursor(bad)).toThrow();
});

test("a page keeps `limit` rows and points after the last one; the last page has no cursor", () => {
  const rows = [1, 2, 3].map((n) => ({ id: id(n), slug: `s${n}` }));
  const p = toPage(rows, 2, (r) => r.slug, 3);
  expect(p.items.map((r) => r.slug)).toEqual(["s1", "s2"]);
  expect(decodeCursor(p.nextCursor!)).toEqual(["s2", id(2)]);
  expect(toPage(rows.slice(0, 2), 2, (r) => r.slug, 2).nextCursor).toBeNull();
});

test("after the cursor: past the key, or the same key with a later id (ties never skip)", () => {
  expect(afterCursor("slug", "asc", undefined)).toEqual({});
  expect(afterCursor("slug", "asc", encodeCursor("b", id(5)))).toEqual({ OR: [{ slug: { gt: "b" } }, { slug: "b", id: { gt: id(5) } }] });
  const d = afterCursor("createdAt", "desc", encodeCursor("2026-12-15T00:00:00.000Z", id(1)), (k) => new Date(k)) as { OR: object[] };
  expect(d.OR[0]).toEqual({ createdAt: { lt: new Date("2026-12-15T00:00:00.000Z") } });
});
