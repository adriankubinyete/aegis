// Console appearance: a style (layout look) and colors (4 base colors -> every token, always legible).
// Color logic ported from an earlier internal app. Pure: no DOM here.

export type Style = "modern" | "cgit";
export type Mode = "system" | "dark" | "light";
export type Scheme = "dark" | "light";
export interface Base {
  bgDark: string;
  bgLight: string;
  /** 30%: hover blocks (cgit), row tint (modern) */
  c30: string;
  /** 10%: primary button, links, active tab */
  c10: string;
}
export interface Appearance {
  v: 1;
  style: Style;
  mode: Mode;
  preset: string;
  base: Base;
}

const BG = { bgDark: "#121314", bgLight: "#f3f1ec" };
// ids are stored in each browser: never rename an id (names can change)
export const PRESETS: { id: string; name: string; base: Base }[] = [
  // Aegis identity (DESIGN.md): ink, paper, brand; c30 = calmer light blue (cyan stays rare)
  { id: "aegis", name: "aegis", base: { bgDark: "#0b0b0d", bgLight: "#eef3fb", c30: "#8fb0ff", c10: "#1e3a8a" } },
  { id: "uoe", name: "uoe", base: { ...BG, c30: "#ff70fa", c10: "#1954b3" } },
  { id: "laranja-lilas", name: "dacctal", base: { ...BG, c30: "#d9a8ff", c10: "#ff9e5e" } },
  { id: "lima-violeta", name: "terminal", base: { ...BG, c30: "#b7a4ff", c10: "#c3f26b" } },
  { id: "ambar-ciano", name: "fósforo", base: { ...BG, c30: "#6fe3d6", c10: "#ffbf3c" } },
  { id: "ciano-rosa", name: "algodão-doce", base: { ...BG, c30: "#f2a7c3", c10: "#8fd6dc" } },
  { id: "por-do-sol", name: "pôr do sol", base: { ...BG, c30: "#ff8f70", c10: "#ffd166" } },
  { id: "oceano", name: "oceano", base: { bgDark: "#0f1720", bgLight: "#edf3f7", c30: "#7fb8ff", c10: "#4fd1c5" } },
  { id: "floresta", name: "floresta", base: { bgDark: "#111a14", bgLight: "#eef3ec", c30: "#c5e3a5", c10: "#5fbf6a" } },
  { id: "morango", name: "morango", base: { ...BG, c30: "#ff8fab", c10: "#ff4d6d" } },
  { id: "twilight", name: "twilight", base: { bgDark: "#16142a", bgLight: "#f1eef8", c30: "#ff9e7a", c10: "#a78bfa" } },
  { id: "dusk", name: "dusk", base: { bgDark: "#1c1716", bgLight: "#f6efe8", c30: "#f4a261", c10: "#6d8bd8" } },
  { id: "aurora", name: "aurora", base: { ...BG, c30: "#9b7bff", c10: "#7af0c2" } },
  { id: "leonardo", name: "leonardo", base: { bgDark: "#030303", bgLight: "#f7eeee", c30: "#8b0000", c10: "#e0101e" } },
];
/** presets with no light scheme */
const DARK_ONLY = new Set(["leonardo"]);
export const isDarkOnly = (a: Pick<Appearance, "preset">) => DARK_ONLY.has(a.preset);

export const DEFAULT_APPEARANCE: Appearance = { v: 1, style: "modern", mode: "system", preset: "aegis", base: PRESETS[0]!.base };

// ---------- color ----------
const HEX = /^#[0-9a-f]{6}$/i;
export const isHex = (x: unknown): x is string => typeof x === "string" && HEX.test(x);
const rgb = (h: string) => [1, 3, 5].map((i) => Number.parseInt(h.slice(i, i + 2), 16));
const toHex = (c: number[]) =>
  `#${c
    .map((v) =>
      Math.round(Math.min(255, Math.max(0, v)))
        .toString(16)
        .padStart(2, "0"),
    )
    .join("")}`;

function luminance(h: string): number {
  const [r = 0, g = 0, b = 0] = rgb(h).map((v) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
/** WCAG contrast ratio (1..21). */
export function contrast(a: string, b: string): number {
  const [x = 0, y = 0] = [luminance(a), luminance(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
}
/** sRGB mix: `t` is the share of `b`. */
export function mix(a: string, b: string, t: number): string {
  const cb = rgb(b);
  return toHex(rgb(a).map((v, i) => v + ((cb[i] ?? 0) - v) * t));
}

const MIN = 4.5;
const SOFT: [string, string] = ["#141414", "#f4f2ee"];
const PURE: [string, string] = ["#000000", "#ffffff"];
const worst = (c: string, on: string[]) => Math.min(...on.map((b) => contrast(c, b)));
const best = (on: string[], [x, y]: [string, string]) => (worst(x, on) >= worst(y, on) ? x : y);
/** Text over `on`: soft tones when they pass, pure black/white when not. */
function onColor(...on: string[]): string {
  const soft = best(on, SOFT);
  return worst(soft, on) >= MIN ? soft : best(on, PURE);
}
/** Moves `c` towards `ink` until it reads on every surface. */
function legibleOn(c: string, on: string[], ink: string): string {
  for (let t = 0; t <= 1.0001; t += 0.05) {
    const m = mix(c, ink, Math.min(t, 1));
    if (worst(m, on) >= MIN) return m;
  }
  return ink;
}

export type Tokens = {
  bg: string;
  surface: string;
  "surface-2": string;
  "row-hover": string;
  line: string;
  ink: string;
  muted: string;
  accent: string;
  "accent-ink": string;
  hover: string;
  "hover-ink": string;
  link: string;
  danger: string;
  /** keyboard focus ring; the accent when unset */
  ring?: string;
};

/** The Aegis identity (DESIGN.md front matter): exact tokens instead of derived ones, while the "aegis" preset is untouched. */
const AEGIS_EXACT: Record<Scheme, Partial<Tokens>> = {
  dark: {
    // grafite neutro: the brand blue stays on buttons, links and focus only
    surface: "#18181b",
    "surface-2": "#232328",
    line: "#35353d",
    ink: "#ededf0",
    muted: "#9a9aa5",
    link: "#8fb0ff",
    danger: "#ff7a6e",
    "accent-ink": "#ffffff",
    ring: "#22d3ee",
  },
  light: {
    surface: "#ffffff",
    "surface-2": "#e3eaf6",
    line: "#d5dbe7",
    ink: "#090f22",
    muted: "#4a5160",
    link: "#1e3a8a",
    danger: "#b4231a",
    "accent-ink": "#ffffff",
    ring: "#1e3a8a",
  },
};
const sameBase = (a: Base, b: Base) => a.bgDark === b.bgDark && a.bgLight === b.bgLight && a.c30 === b.c30 && a.c10 === b.c10;

/** Tokens for an appearance: derived from the base colors, exact for the untouched Aegis preset. */
export function tokensFor(a: Pick<Appearance, "preset" | "base">, scheme: Scheme): Tokens {
  const t = deriveTokens(a.base, scheme);
  const aegis = PRESETS[0]!;
  return a.preset === aegis.id && sameBase(a.base, aegis.base) ? { ...t, ...AEGIS_EXACT[scheme] } : t;
}

export function deriveTokens(base: Base, scheme: Scheme): Tokens {
  const bg = scheme === "dark" ? base.bgDark : base.bgLight;
  const { c30, c10 } = base;
  // text must read on every surface; on a mid-gray background the surfaces shrink until it does
  let ink = onColor(bg);
  let surf = { surface: bg, "surface-2": bg, "row-hover": bg };
  for (const k of [1, 0.5, 0]) {
    const pull = onColor(bg);
    surf = { surface: mix(bg, pull, 0.04 * k), "surface-2": mix(bg, pull, 0.075 * k), "row-hover": mix(bg, c30, 0.14 * k) };
    ink = onColor(bg, ...Object.values(surf));
    if (worst(ink, [bg, ...Object.values(surf)]) >= MIN) break;
  }
  const on = [bg, ...Object.values(surf)];
  const danger = contrast(bg, "#000000") < contrast(bg, "#ffffff") ? "#ff7a6e" : "#b4231a";
  return {
    bg,
    ...surf,
    line: mix(bg, ink, 0.18),
    ink,
    muted: legibleOn(mix(ink, bg, 0.36), on, ink),
    accent: c10,
    "accent-ink": onColor(c10),
    hover: c30,
    "hover-ink": onColor(c30),
    link: legibleOn(c10, on, ink),
    danger: legibleOn(danger, on, ink),
  };
}

/** Tokens -> the CSS variables the components use. The style decides how hover and selection look. */
export function cssVars(t: Tokens, style: Style): Record<string, string> {
  const cgit = style === "cgit";
  return {
    "--background": t.bg,
    "--foreground": t.ink,
    "--surface": t.surface,
    "--surface-2": t["surface-2"],
    "--muted": t["surface-2"],
    "--muted-foreground": t.muted,
    "--border": t.line,
    "--primary": t.accent,
    "--primary-foreground": t["accent-ink"],
    "--destructive": t.danger,
    "--ring": t.ring ?? t.accent,
    "--link": t.link,
    // modern: the text color, translucent (white on dark, black on light), so hover and selection never tint blue
    "--hover": cgit ? t.hover : `color-mix(in oklab, ${t.ink} 5%, transparent)`,
    "--hover-foreground": cgit ? t["hover-ink"] : t.ink,
    "--selected": cgit ? t.accent : `color-mix(in oklab, ${t.ink} 9%, transparent)`,
    "--selected-foreground": cgit ? t["accent-ink"] : t.ink,
  };
}

const MODES: Mode[] = ["system", "dark", "light"];
const STYLES: Style[] = ["modern", "cgit"];
const isObj = (x: unknown): x is Record<string, unknown> => typeof x === "object" && x !== null && !Array.isArray(x);

/** Anything invalid becomes the default (the value comes from localStorage). */
/** The aegis preset before the graphite dark palette (navy background): a saved copy of it moves to the new base. */
const OLD_AEGIS_DARK = "#090f22";

export function parseAppearance(x: unknown): Appearance {
  if (!isObj(x) || x.v !== 1 || !isObj(x.base)) return DEFAULT_APPEARANCE;
  const b = x.base;
  if (![b.bgDark, b.bgLight, b.c30, b.c10].every(isHex)) return DEFAULT_APPEARANCE;
  const low = (s: unknown) => (s as string).toLowerCase();
  const aegis = PRESETS[0]!;
  const oldAegis =
    x.preset === aegis.id &&
    low(b.bgDark) === OLD_AEGIS_DARK &&
    low(b.bgLight) === aegis.base.bgLight &&
    low(b.c30) === aegis.base.c30 &&
    low(b.c10) === aegis.base.c10;
  return {
    v: 1,
    style: STYLES.includes(x.style as Style) ? (x.style as Style) : "modern",
    mode: MODES.includes(x.mode as Mode) ? (x.mode as Mode) : "system",
    preset: typeof x.preset === "string" && /^[a-z0-9-]{1,32}$/.test(x.preset) ? x.preset : "custom",
    base: { bgDark: oldAegis ? aegis.base.bgDark : low(b.bgDark), bgLight: low(b.bgLight), c30: low(b.c30), c10: low(b.c10) },
  };
}

/** What public/theme-boot.js reads to paint before React loads (no flash). */
export interface BootPayload {
  appearance: Appearance;
  style: Style;
  mode: Mode;
  dark: Record<string, string>;
  light: Record<string, string>;
}
export function bootPayload(a: Appearance): BootPayload {
  const vars = (s: Scheme) => cssVars(tokensFor(a, s), a.style);
  return { appearance: a, style: a.style, mode: isDarkOnly(a) ? "dark" : a.mode, dark: vars("dark"), light: vars("light") };
}
export const STORAGE_KEY = "aegis.appearance";
