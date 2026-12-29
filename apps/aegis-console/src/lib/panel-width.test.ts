import { expect, test } from "bun:test";
import { clampWidth, PANEL, parseWidth } from "./panel-width";

test("the width stays within the limits and leaves part of the page in sight", () => {
  expect(clampWidth(700, 1600)).toBe(700);
  expect(clampWidth(10, 1600)).toBe(PANEL.min);
  expect(clampWidth(5000, 3000)).toBe(PANEL.max);
  expect(clampWidth(5000, 1000)).toBe(850);
});

test("a saved width that is not one becomes the starting width", () => {
  expect(parseWidth("800")).toBe(800);
  for (const bad of [null, "", "abc", "1e3", "-500", "99999", "100", "calc(1px)"]) expect(parseWidth(bad)).toBe(PANEL.start);
});
