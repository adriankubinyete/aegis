// The console on its own address has no cookie of the sign-in pages: it asks for a one-time code and exchanges it for its
// own cookie. PKCE: the code works only in the tab that asked for it, so nobody can sign this browser in with theirs.
import { authUrl, CONFIG, SPLIT } from "./config";
import { FLASH_KEY } from "./flash";

const KEY = "aegis.signin";
/** set when a session opens, until the API takes it: refused before that, the browser is not keeping the cookie, and
 *  asking again would never end */
const OPENED = "aegis.opened";

const b64url = (b: Uint8Array) =>
  btoa(String.fromCharCode(...b))
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
const here = () => location.pathname + location.search;

/** The page that gives this tab its code, and comes back to where it was. */
async function enterPath(to: string, reason = "") {
  const verifier = b64url(crypto.getRandomValues(new Uint8Array(32)));
  sessionStorage.setItem(KEY, verifier);
  const challenge = b64url(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier))));
  return `/login/console?to=${encodeURIComponent(to)}&challenge=${challenge}${reason}`;
}

let leaving = false;
/** this page had a session: losing it now means it ended, not that nobody signed in yet */
let worked = false;
// back to this page from the browser's memory (the Back button): what waited for the sign-in would wait forever
if (typeof window !== "undefined") window.addEventListener("pageshow", (e) => e.persisted && leaving && location.reload());

/** The session ended, or it needs a second factor: to the sign-in pages and back. False: the page stays. */
export async function toLogin(stepup: boolean): Promise<boolean> {
  if (leaving) return true; // many requests fail at once: one trip
  leaving = true;
  const reason = worked && !stepup ? "&reason=expired" : "";
  if (!SPLIT) {
    location.assign(`${stepup ? "/login/stepup" : "/login"}?return_to=${encodeURIComponent(here())}${reason}`);
    return true;
  }
  if (!stepup && sessionStorage.getItem(OPENED)) {
    sessionStorage.removeItem(OPENED); // a reload tries again
    leaving = false;
    return false;
  }
  const enter = await enterPath(here(), reason);
  location.assign(authUrl(stepup ? `/login/stepup?return_to=${encodeURIComponent(enter)}` : enter));
  return true;
}

/** The API answered with the session. */
export function sessionWorks() {
  worked = true;
  if (SPLIT) sessionStorage.removeItem(OPENED);
}

/** Before the first screen: back from the sign-in pages with a code, opens the session. */
export async function openSession() {
  const code = /^#signin=([\w-]{43})$/.exec(location.hash)?.[1];
  if (!SPLIT || !code) return;
  history.replaceState(null, "", here());
  const verifier = sessionStorage.getItem(KEY);
  sessionStorage.removeItem(KEY);
  if (!verifier) return; // not asked by this tab: the first request goes through sign-in again
  const r = await fetch(`${CONFIG.api}/admin/session/exchange`, {
    method: "POST",
    credentials: "include",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ code, verifier }),
  }).catch(() => null);
  if (!r?.ok) return;
  sessionStorage.setItem(OPENED, "1");
  const { signedInWith } = (await r.json()) as { signedInWith: string | null };
  if (signedInWith) sessionStorage.setItem(FLASH_KEY, JSON.stringify({ kind: "signed-in", method: signedInWith }));
}
