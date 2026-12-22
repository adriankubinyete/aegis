import { requests } from "@aegis/contracts";
import { type ZodType, z } from "zod";

// the console's CSP has no 'unsafe-eval': zod must not compile parsers with new Function
z.config({ jitless: true });

const cache = new Map<string, { body?: ZodType; query?: ZodType } | null>();
const compile = (key: string) => {
  if (!cache.has(key)) {
    const r = requests[key];
    const to = (s: unknown) => (s ? z.fromJSONSchema(s as never, { defaultTarget: "openapi-3.0" }) : undefined);
    cache.set(key, r ? { body: to(r.body), query: to(r.query) } : null);
  }
  return cache.get(key);
};

// the API trims strings before checking them (zod .trim()), which the spec cannot say: a trimmed copy is checked too,
// so the console never refuses what the API accepts; undefined query params are not sent at all
const clean = (v: unknown): unknown => {
  if (typeof v === "string") return v.trim();
  if (Array.isArray(v)) return v.map(clean);
  if (v && typeof v === "object")
    return Object.fromEntries(Object.entries(v).flatMap(([k, x]) => (x === undefined ? [] : [[k, clean(x)]])));
  return v;
};

const UNIT: Record<string, string> = { string: "caracteres", array: "itens" };

/** One issue in Portuguese: the field (its last key) and what is wrong with it. */
function say(issue: z.core.$ZodIssue): string {
  const key = issue.path.filter((p) => typeof p === "string").at(-1);
  const field = key ? `"${key}"` : "O valor";
  const i = issue as z.core.$ZodIssue & { origin?: string; maximum?: number | bigint; minimum?: number | bigint };
  const unit = UNIT[i.origin ?? ""];
  if (i.code === "too_big") return unit ? `${field} passa do limite de ${i.maximum} ${unit}.` : `${field} passa do máximo de ${i.maximum}.`;
  if (i.code === "too_small" && i.origin === "string" && Number(i.minimum) <= 1) return `${field} não pode ficar vazio.`;
  if (i.code === "too_small")
    return unit ? `${field} precisa de pelo menos ${i.minimum} ${unit}.` : `${field} está abaixo do mínimo de ${i.minimum}.`;
  const other: Record<string, string> = { invalid_value: "tem um valor que não é aceito", invalid_format: "não está no formato esperado" };
  return `${field} ${other[i.code] ?? "é inválido"}.`;
}

/**
 * The request against the API's own schema, before it is sent: null when it passes (or the route is unknown), else the
 * first problem in Portuguese. The API checks again; this only saves a request that would come back 400.
 */
export function requestProblem(method: string, path: string, query: unknown, body: unknown): string | null {
  const s = compile(`${method} ${path}`);
  if (!s) return null;
  for (const [schema, value] of [
    [s.query, query ?? {}],
    [s.body, body],
  ] as const) {
    if (!schema || (value === undefined && schema === s.body)) continue;
    // fields the API does not trim (a password with a minimum) or normalizes otherwise: the raw value passing is enough
    const r = schema.safeParse(clean(value));
    if (!r.success && !schema.safeParse(value).success) return say(r.error.issues[0] as z.core.$ZodIssue);
  }
  return null;
}
