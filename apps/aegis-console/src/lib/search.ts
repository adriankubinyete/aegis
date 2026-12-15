// Client-side search for the console tables (the lists come whole from the API).

import { useEffect, useState } from "react";

/** `value`, once it stopped changing for `ms` (a search box asks the server only after typing pauses). */
export function useDebounced<T>(value: T, ms = 250) {
  const [v, setV] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setV(value), ms);
    return () => clearTimeout(t);
  }, [value, ms]);
  return v;
}

/** Lower case, no accents, trimmed: "São" -> "sao". */
export const normalize = (s: string) =>
  s
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .trim();

/** Every word of the query appears in at least one of the fields. An empty query matches everything. */
export function matches(query: string, ...fields: (string | null | undefined)[]) {
  const words = normalize(query).split(/\s+/).filter(Boolean);
  if (!words.length) return true;
  const hay = fields.filter((f): f is string => typeof f === "string").map(normalize);
  return words.every((w) => hay.some((h) => h.includes(w)));
}
