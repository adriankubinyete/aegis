import { expect, test } from "bun:test";
import { requests } from "@aegis/contracts";
import { requestProblem } from "./request-check";

test("every request schema of the API compiles", () => {
  for (const key of Object.keys(requests)) {
    const [method = "", path = ""] = key.split(" ");
    expect(() => requestProblem(method, path, {}, undefined)).not.toThrow();
  }
});

test("refuses what the API refuses, in Portuguese", () => {
  expect(requestProblem("PATCH", "/me", undefined, { name: "a".repeat(121) })).toBe('"name" passa do limite de 120 caracteres.');
  expect(requestProblem("PATCH", "/me", undefined, { name: "   " })).toBe('"name" não pode ficar vazio.');
  expect(requestProblem("GET", "/admin/apps", { q: "x".repeat(101) }, undefined)).toContain("100 caracteres");
});

test("lets through what the API accepts", () => {
  expect(requestProblem("PATCH", "/me", undefined, { name: "Ana" })).toBeNull();
  // the API trims: 120 characters plus spaces still pass
  expect(requestProblem("PATCH", "/me", undefined, { name: ` ${"a".repeat(120)} ` })).toBeNull();
  expect(requestProblem("GET", "/admin/apps", { limit: 50, q: undefined, cursor: undefined }, undefined)).toBeNull();
  expect(requestProblem("GET", "/not/a/route", { x: 1 }, undefined)).toBeNull();
});
