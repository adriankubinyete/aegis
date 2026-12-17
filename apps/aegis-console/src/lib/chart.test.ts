import { expect, test } from "bun:test";
import { longDay, niceMax, plural, shortDay } from "./chart";

test("the axis top is round, even and never below the data", () => {
  expect([0, 1, 3, 7, 34, 100, 101, 950].map(niceMax)).toEqual([2, 2, 4, 8, 40, 100, 200, 1000]);
  for (let n = 0; n < 3000; n++) {
    expect(niceMax(n)).toBeGreaterThanOrEqual(n);
    expect(niceMax(n) % 2).toBe(0);
  }
});
test("days keep their date in any time zone", () => {
  expect(shortDay("2026-12-01")).toBe("01/12");
  expect(longDay("2026-12-16")).toBe("quarta-feira, 16/12");
});
test("plural", () => {
  expect([0, 1, 1234].map((n) => plural(n, "acesso", "acessos"))).toEqual(["0 acessos", "1 acesso", "1.234 acessos"]);
});
