// Applies the appearance to <html> and keeps it in this browser (localStorage). No account storage yet.
import { type Appearance, bootPayload, DEFAULT_APPEARANCE, parseAppearance, STORAGE_KEY } from "./theme";

const DARK = "(prefers-color-scheme: dark)";

export function loadAppearance(): Appearance {
  try {
    return parseAppearance(JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "null")?.appearance);
  } catch {
    return DEFAULT_APPEARANCE;
  }
}

function paint(a: Appearance) {
  const p = bootPayload(a);
  const dark = p.mode === "dark" || (p.mode === "system" && matchMedia(DARK).matches);
  const root = document.documentElement;
  for (const [k, v] of Object.entries(dark ? p.dark : p.light)) root.style.setProperty(k, v);
  root.style.colorScheme = dark ? "dark" : "light";
  root.dataset.style = a.style;
}

export function saveAppearance(a: Appearance) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(bootPayload(a)));
  paint(a);
}

/** Once at startup: paint, and follow the system when the mode is "system". */
export function startAppearance() {
  paint(loadAppearance());
  matchMedia(DARK).addEventListener("change", () => paint(loadAppearance()));
}
