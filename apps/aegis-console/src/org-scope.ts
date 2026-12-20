// The organization chosen in the top bar: every table but Organizações shows what a member of that org would see.
// null = all organizations (for who has access to Aegis). Kept in localStorage, validated on read.
import { useSyncExternalStore } from "react";

const KEY = "aegis.org";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const subs = new Set<() => void>();

/** the stored id, or null when missing or not a uuid (localStorage is untrusted) */
export function readOrgScope(): string | null {
  try {
    const v = localStorage.getItem(KEY);
    return v && UUID.test(v) ? v : null;
  } catch {
    return null;
  }
}

export function setOrgScope(id: string | null) {
  try {
    if (id && UUID.test(id)) localStorage.setItem(KEY, id);
    else localStorage.removeItem(KEY);
  } catch {
    // storage off (private mode): the choice lasts until reload
  }
  for (const f of subs) f();
}

const subscribe = (f: () => void) => {
  subs.add(f);
  const onStorage = (e: StorageEvent) => e.key === KEY && f(); // another tab changed it
  window.addEventListener("storage", onStorage);
  return () => {
    subs.delete(f);
    window.removeEventListener("storage", onStorage);
  };
};

/** the chosen org id (null = all); re-renders when it changes, in this tab or another */
export const useOrgScope = () => useSyncExternalStore(subscribe, readOrgScope, () => null);
