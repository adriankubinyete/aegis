import { useState } from "react";
import type { Filters } from "@/components/filter-menu";
import { SEARCH_MAX } from "@/components/ui/search-input";

// the URL is untrusted and skips the field's maxLength: each value is cut to the API's limit (search: 100); the API checks what it means
const MAX = SEARCH_MAX;
const ANY = "*";
const params = () => new URLSearchParams(location.search);
const read = (k: string, max = MAX) => params().get(k)?.slice(0, max) ?? null;

/** Puts the values in the query string without a new history entry (empty = the param goes away). */
function write(entries: Record<string, string | undefined>) {
  const p = params();
  for (const [k, v] of Object.entries(entries)) v ? p.set(k, v) : p.delete(k);
  const s = p.toString();
  history.replaceState(history.state, "", location.pathname + (s ? `?${s}` : "") + location.hash);
}

/** A string kept in the URL (`?key=`), so a reload or a shared link keeps it. The default is left out of the URL. */
export function useUrlState(key: string, init = "", max = MAX) {
  const [v, setV] = useState(() => read(key, max) ?? init);
  const set = (next: string) => {
    setV(next);
    write({ [key]: next === init ? undefined : next });
  };
  return [v, set] as const;
}

/** A filter menu's values kept in the URL, one param each (`prefix` + key). With none in the URL: `init`. */
export function useUrlFilters(init: Filters = {}, prefix = "f.") {
  const [v, setV] = useState<Filters>(() => {
    const found = [...params().keys()].filter((k) => k.startsWith(prefix) && k !== `${prefix}q`);
    if (!found.length) return init;
    return Object.fromEntries(found.map((k) => [k.slice(prefix.length), read(k) === ANY ? undefined : (read(k) ?? undefined)]));
  });
  const set = (next: Filters) => {
    setV(next);
    const keys = new Set([...Object.keys(v), ...Object.keys(next), ...Object.keys(init)]);
    // "any" over a default that is not (invitations open on "pending"): kept as "*", or a reload would bring the default back
    const same = [...keys].every((k) => next[k] === init[k]);
    write(Object.fromEntries([...keys].map((k) => [prefix + k, same ? undefined : (next[k] ?? (init[k] ? ANY : undefined))])));
  };
  return [v, set] as const;
}
