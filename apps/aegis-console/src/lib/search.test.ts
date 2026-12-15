import { expect, test } from "bun:test";
import { matches, normalize } from "./search";

test("search ignores case and accents; every word must appear in some field", () => {
  expect(normalize("  São PAULO ")).toBe("sao paulo");
  expect(matches("sao", "São Paulo")).toBe(true);
  expect(matches("acme demo", "acme", "Demo Ltda")).toBe(true);
  expect(matches("acme zzz", "acme", "Demo Ltda")).toBe(false);
  expect(matches("", "anything")).toBe(true);
  expect(matches("files:up", "uoe:files:upload")).toBe(true);
  expect(matches("x", null, undefined)).toBe(false);
});
