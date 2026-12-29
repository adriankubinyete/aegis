// The width of a side panel the user can drag. Pure, apart from the two functions that touch localStorage.
export const PANEL = { min: 420, start: 576, max: 1200 };
const KEY = "aegis.logs.panel";

/** Between the limits, and never more than 85% of the window: the list behind stays in sight. */
export const clampWidth = (w: number, windowWidth: number) => Math.round(Math.max(PANEL.min, Math.min(w, PANEL.max, windowWidth * 0.85)));

/** The saved text is untrusted: anything that is not a width within the limits becomes the starting one. */
export function parseWidth(saved: string | null): number {
  const n = saved && /^\d{3,4}$/.test(saved) ? Number(saved) : PANEL.start;
  return n >= PANEL.min && n <= PANEL.max ? n : PANEL.start;
}

export function loadWidth() {
  try {
    return parseWidth(localStorage.getItem(KEY));
  } catch {
    return PANEL.start;
  }
}
export function saveWidth(w: number) {
  try {
    localStorage.setItem(KEY, String(w));
  } catch {} // storage blocked: the width lasts while the page is open
}
