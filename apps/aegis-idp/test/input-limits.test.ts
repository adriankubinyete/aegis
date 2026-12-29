import { expect, test } from "bun:test";
import contract from "../../../packages/contracts/openapi.json";
import { loginVerifyBody } from "../src/passkeys/schemas";
import { totpCode } from "../src/totp/schemas";

// Rule (CLAUDE.md): every string, list and number the API takes has a limit. The contract is generated from the zod
// schemas of the routes; the pages of the console have their own test (aegis-console/src/limits.test.ts).
type Schema = Record<string, unknown> & { items?: Schema; properties?: Record<string, Schema> };
// checked as a whole by its size (below): WebAuthn data, whose inner fields the library reads
const SIZED = /(^\S+ (\/auth\/passkey\/verify|\/auth\/stepup\/verify|\/me\/passkeys)) body\.response(\.|$)/;
/** a pattern with a fixed length, from start to end */
const fixed = (p: unknown) => typeof p === "string" && /^\^.*\$$/.test(p) && !/[*+]|\{\d+,\}/.test(p);

function resolve(s: Schema): Schema {
  if (typeof s.$ref !== "string") return s;
  return resolve(
    s.$ref
      .slice(2)
      .split("/")
      .reduce((o, k) => (o as Record<string, unknown>)[k], contract as unknown) as Schema,
  );
}

/** this value alone, not what is inside it */
function open(s: Schema): boolean {
  const types = [s.type].flat();
  if ("enum" in s || "const" in s) return false;
  if (types.includes("string")) return !("maxLength" in s || s.format === "uuid" || fixed(s.pattern));
  if (types.includes("array")) return !("maxItems" in s);
  return (types.includes("integer") || types.includes("number")) && !("maximum" in s);
}

function unbounded(raw: Schema, path: string): string[] {
  const s = resolve(raw);
  const out = open(s) ? [path] : [];
  if (s.items) out.push(...unbounded(s.items, `${path}[]`));
  for (const x of [s.anyOf, s.oneOf, s.allOf].flat()) if (x) out.push(...unbounded(x as Schema, path));
  for (const [k, v] of Object.entries(s.properties ?? {})) out.push(...unbounded(v, `${path}.${k}`));
  if (s.additionalProperties && typeof s.additionalProperties === "object" && !SIZED.test(path)) out.push(`${path}{}`);
  return out;
}

test("everything the API takes has a limit", () => {
  const missing: string[] = [];
  let seen = 0;
  for (const [path, methods] of Object.entries(contract.paths as unknown as Record<string, Record<string, Schema>>))
    for (const [method, op] of Object.entries(methods)) {
      const at = `${method.toUpperCase()} ${path}`;
      for (const p of (op.parameters as (Schema & { name: string; schema: Schema })[]) ?? []) {
        seen++;
        missing.push(...unbounded(p.schema, `${at} ${p.name}`));
      }
      const content = (op.requestBody as { content?: Record<string, { schema: Schema }> } | undefined)?.content ?? {};
      for (const c of Object.values(content)) {
        seen++;
        missing.push(...unbounded(c.schema, `${at} body`));
      }
    }
  expect(seen).toBeGreaterThan(100); // the walk really read the contract
  expect(missing).toEqual([]);
});

test("a huge passkey answer or code is refused before anything reads it", () => {
  const response = { id: "a", rawId: "a", type: "public-key", response: { clientDataJSON: "a".repeat(4000) } };
  expect(loginVerifyBody.safeParse({ response }).success).toBe(true);
  expect(loginVerifyBody.safeParse({ response: { ...response, response: { clientDataJSON: "a".repeat(40_000) } } }).success).toBe(false);
  expect(totpCode.safeParse("123 456").success).toBe(true);
  expect(totpCode.safeParse(`123456${" ".repeat(1000)}`).success).toBe(false);
});
