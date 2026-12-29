import { expect, test } from "bun:test";
import { PAGE_SIZE, pagesOf, paginate } from "./paging";

const rows = Array.from({ length: 42 }, (_, i) => i + 1);

test("tables show 20 rows per page", () => {
  expect(PAGE_SIZE).toBe(20);
  const p = paginate(rows, 0);
  expect(p.items).toEqual(rows.slice(0, 20));
  expect(p).toMatchObject({ page: 0, pages: 3, from: 1, to: 20, total: 42 });
});

test("the last page is partial", () => {
  expect(paginate(rows, 2)).toMatchObject({ items: rows.slice(40), from: 41, to: 42, pages: 3 });
});

test("a page out of range is clamped (e.g. after a filter shrinks the list)", () => {
  expect(paginate(rows, 9).page).toBe(2);
  expect(paginate(rows, -1).page).toBe(0);
  expect(paginate(rows.slice(0, 5), 2)).toMatchObject({ page: 0, pages: 1, from: 1, to: 5 });
});

test("an empty list is one empty page", () => {
  expect(paginate([], 0)).toMatchObject({ items: [], page: 0, pages: 1, from: 0, to: 0, total: 0 });
});

test("the last page of a list of the API never asks for more than the offset it accepts", () => {
  expect(pagesOf(0)).toBe(1);
  expect(pagesOf(41)).toBe(3);
  expect((pagesOf(5_000_000) - 1) * PAGE_SIZE).toBeLessThanOrEqual(1_000_000);
});
