import { expect, test } from "bun:test";
import { addChips, isRedirectUri, splitChips } from "./chips";

test("pasted text splits on new lines, commas and spaces", () => {
  expect(splitChips("https://a.test/cb\nhttps://b.test/cb, https://c.test/cb  https://d.test/cb\r\n")).toEqual([
    "https://a.test/cb",
    "https://b.test/cb",
    "https://c.test/cb",
    "https://d.test/cb",
  ]);
  expect(splitChips("  ,\n ")).toEqual([]);
});

test("adding skips duplicates and stops at the maximum", () => {
  expect(addChips(["a"], ["a", "b", "b", "c"], 10)).toEqual(["a", "b", "c"]);
  expect(addChips(["a", "b"], ["c", "d"], 3)).toEqual(["a", "b", "c"]);
});

test("redirect URI rule matches the API: absolute http or https, no fragment", () => {
  expect(isRedirectUri("https://app.test/cb")).toBe(true);
  expect(isRedirectUri("http://localhost:5173/cb")).toBe(true);
  expect(isRedirectUri("http://127.0.0.1/cb")).toBe(true);
  expect(isRedirectUri("http://app.test/cb")).toBe(true);
  expect(isRedirectUri("javascript:alert(1)")).toBe(false);
  expect(isRedirectUri("https://app.test/cb#x")).toBe(false);
  expect(isRedirectUri("localhost")).toBe(false);
});

test("the refusal reason names the exact problem", async () => {
  const { redirectUriProblem } = await import("./chips");
  expect(redirectUriProblem("https://app.test/cb")).toBeNull();
  expect(redirectUriProblem("uoe.interno.falevox.com.br")).toBe("Falta o https://. Ex.: https://uoe.interno.falevox.com.br");
  expect(redirectUriProblem("http://app.test/cb")).toBeNull();
  expect(redirectUriProblem("https://app.test/cb#x")).toBe("Tire o #fragmento do fim.");
  expect(redirectUriProblem("ftp://app.test")).toBe("Use http:// ou https://.");
});
