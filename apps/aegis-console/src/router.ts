import { useEffect, useState } from "react";
import { CONFIG } from "./config";

/** Where the console is served: the root of its own address, or /console/ (the IdP serves index.html for every path under it). */
export const BASE = CONFIG.base;
const NAV = "aegis:navigate";

/** The route: the path after BASE, e.g. "/apps/123"; the overview (home) when empty. */
const get = () => {
  const p = location.pathname.startsWith(BASE) ? location.pathname.slice(BASE.length - 1) : "/";
  return p === "/" ? "/overview" : p;
};

// screens with unsaved changes (matrix drafts): leaving asks first
const guards = new Set<string>();
const LEAVE = "Há alterações não aplicadas. Sair e descartar?";
const mayLeave = () => guards.size === 0 || confirm(LEAVE);

/** While `dirty`, leaving the screen (console link, reload, closing the tab) asks before discarding. */
export function useLeaveGuard(dirty: boolean) {
  useEffect(() => {
    if (!dirty) return;
    const key = crypto.randomUUID();
    guards.add(key);
    const onUnload = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", onUnload);
    return () => {
      guards.delete(key);
      window.removeEventListener("beforeunload", onUnload);
    };
  }, [dirty]);
}

/** Goes to a console path (as from href()) without reloading the page. */
export function navigate(to: string) {
  if (to === location.pathname + location.search + location.hash) return;
  if (!mayLeave()) return;
  guards.clear();
  history.pushState(null, "", to);
  window.dispatchEvent(new Event(NAV));
}

/** A plain left click on a link inside the console: handled here, so the page does not reload. */
function onClick(e: MouseEvent) {
  if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
  const a = (e.target as Element | null)?.closest?.("a");
  if (!a || (a.target && a.target !== "_self") || a.hasAttribute("download")) return;
  const url = new URL(a.href, location.href);
  if (url.origin !== location.origin || !url.pathname.startsWith(BASE)) return;
  e.preventDefault();
  navigate(url.pathname + url.search + url.hash); // the hash names a tab (OrgDetail)
}

export function usePath(): string {
  const [p, setP] = useState(get);
  useEffect(() => {
    const f = () => setP(get());
    window.addEventListener("popstate", f);
    window.addEventListener(NAV, f);
    document.addEventListener("click", onClick);
    return () => {
      window.removeEventListener("popstate", f);
      window.removeEventListener(NAV, f);
      document.removeEventListener("click", onClick);
    };
  }, []);
  return p;
}
