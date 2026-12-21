import { expect, test } from "bun:test";
import { ALL_PERMISSIONS, ORG_PERMISSIONS } from "../../../aegis-idp/src/authorization/aegis-catalog";
import { ALL_KEYS, AREAS, COMPANY_KEYS, changes, flip, MODELS, sumOf } from "./aegis-perms";

test("every permission of the API has a name here, once, and nothing else does", () => {
  expect([...ALL_KEYS].sort()).toEqual([...ALL_PERMISSIONS].sort());
  expect([...COMPANY_KEYS].sort()).toEqual([...ORG_PERMISSIONS].sort());
  expect(new Set(AREAS.flatMap((a) => a.perms.map((p) => p.label))).size).toBe(ALL_KEYS.length);
  for (const m of MODELS) for (const p of m.perms) expect(ALL_KEYS).toContain(p);
});

test("what a person may do is the sum of the groups, saying which ones give it", () => {
  const s = sumOf([
    { name: "Suporte", permissions: ["users:read", "audit:read"] },
    { name: "Leitura", permissions: ["users:read"] },
  ]);
  expect(s.get("users:read")).toEqual(["Suporte", "Leitura"]);
  expect(s.get("audit:read")).toEqual(["Suporte"]);
  expect(s.has("users:delete")).toBe(false);
});

test("flip and changes", () => {
  expect(flip(["a"], "b")).toEqual(["a", "b"]);
  expect(flip(["a", "b"], "a")).toEqual(["b"]);
  expect(changes(["a", "b"], ["b", "c"])).toBe(2);
  expect(changes(["a", "b"], ["b", "a"])).toBe(0);
});
