import { expect, test } from "bun:test";
import { redirectUri } from "../src/applications/schemas";

const ok = (v: string) => redirectUri.safeParse(v).success;

test("redirect URIs: absolute http or https, no fragment", () => {
  expect(ok("https://app.test/cb")).toBe(true);
  expect(ok("http://app.interno.example.com/cb")).toBe(true);
  expect(ok("http://localhost:4000/cb")).toBe(true);
  expect(ok("https://app.test/cb#x")).toBe(false);
  expect(ok("app.interno.example.com")).toBe(false);
  expect(ok("javascript:alert(1)")).toBe(false);
  expect(ok("ftp://app.test/cb")).toBe(false);
});
