// Validation errors (`details` of a validation_error) -> a Portuguese message per form field.
// The API answers in English with a JSON pointer per issue ("/redirectUris/0"); the first segment is the field.

/** The IdP's own validation messages (apps/aegis-idp/src/**​/schemas.ts). */
export const EXACT: Record<string, string> = {
  "must be an absolute http or https URI without fragment": "use uma URI completa, com http:// ou https://, sem #fragmento.",
  "must match ^[a-z][a-z0-9_-]*$": "use só letras minúsculas, números, - e _, começando por uma letra.",
  "must be segments ^[a-z][a-z0-9_-]*$ joined by dots":
    "use letras minúsculas, números, - e _, com ponto entre os níveis (ex.: panel.alerts).",
  "6 digits": "digite os 6 dígitos.",
};
/** zod's default messages, by what they say. */
const PATTERNS: [RegExp, string][] = [
  [/too small|at least|>=|must contain at least/i, "muito curto."],
  [/too big|at most|<=|must contain at most/i, "muito longo."],
  [/email/i, "e-mail inválido."],
  [/url|uri/i, "endereço inválido."],
  [/uuid/i, "identificador inválido."],
  [/required|received undefined/i, "obrigatório."],
];

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const translate = (m: string) => EXACT[m] ?? PATTERNS.find(([re]) => re.test(m))?.[1] ?? "valor inválido.";

export interface FieldErrors {
  /** field name (API body key) -> message */
  byField: Map<string, string>;
  /** issues with no field, for the banner */
  rest: string[];
}

export function fieldErrors(details: unknown): FieldErrors {
  const byField = new Map<string, string>();
  const rest: string[] = [];
  if (!Array.isArray(details)) return { byField, rest };
  for (const d of details as { path?: unknown; message?: unknown }[]) {
    const [field, index] = String(d.path ?? "")
      .split("/")
      .filter(Boolean);
    const text = translate(String(d.message ?? ""));
    if (!field) {
      rest.push(cap(text));
      continue;
    }
    // an index means an item of a list field (a chip)
    const msg = index !== undefined && /^\d+$/.test(index) ? `Item ${Number(index) + 1}: ${text}` : cap(text);
    const prev = byField.get(field);
    byField.set(field, prev ? `${prev} ${msg}` : msg);
  }
  return { byField, rest };
}
