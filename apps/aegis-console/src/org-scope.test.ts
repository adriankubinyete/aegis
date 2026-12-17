import { beforeEach, expect, test } from "bun:test";
import { readOrgScope, setOrgScope } from "./org-scope";

const store = new Map<string, string>();
beforeEach(() => {
  store.clear();
  globalThis.localStorage = {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => void store.set(k, v),
    removeItem: (k: string) => void store.delete(k),
  } as unknown as Storage;
});

test("the chosen org is kept; anything that is not a uuid reads as 'all'", () => {
  expect(readOrgScope()).toBeNull();
  setOrgScope("0b7e2c1a-1111-4222-8333-944455556666");
  expect(readOrgScope()).toBe("0b7e2c1a-1111-4222-8333-944455556666");
  store.set("aegis.org", "<script>");
  expect(readOrgScope()).toBeNull();
  setOrgScope(null);
  expect(store.has("aegis.org")).toBe(false);
});
