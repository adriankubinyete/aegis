import { expect, test } from "bun:test";
import { contrast, DEFAULT_APPEARANCE, deriveTokens, PRESETS, parseAppearance, tokensFor } from "./theme";

test("every preset reads in both schemes (WCAG 4.5:1)", () => {
  const random = Array.from({ length: 40 }, (_, i) => {
    const h = (n: number) => `#${((n * 2654435761) >>> 8).toString(16).padStart(6, "0").slice(-6)}`;
    return { bgDark: h(i + 1), bgLight: h(i + 101), c30: h(i + 201), c10: h(i + 301) };
  });
  for (const base of [...PRESETS.map((p) => p.base), ...random])
    for (const s of ["dark", "light"] as const) {
      const t = deriveTokens(base, s);
      for (const [fg, bg] of [
        [t.ink, t.bg],
        [t.ink, t.surface],
        [t.ink, t["surface-2"]],
        [t.ink, t["row-hover"]],
        [t.muted, t.bg],
        [t.link, t.bg],
        [t.danger, t.bg],
        [t["accent-ink"], t.accent],
        [t["hover-ink"], t.hover],
      ] as const)
        expect(contrast(fg, bg)).toBeGreaterThanOrEqual(4.5);
    }
});

test("garbage from localStorage becomes the default", () => {
  expect(parseAppearance(null)).toEqual(DEFAULT_APPEARANCE);
  expect(parseAppearance({ v: 1, base: { bgDark: "red" } })).toEqual(DEFAULT_APPEARANCE);
  const ok = parseAppearance({ v: 1, style: "cgit", mode: "x", preset: "<b>", base: { ...PRESETS[1]!.base, c10: "#ABCDEF" } });
  expect(ok).toMatchObject({ style: "cgit", mode: "system", preset: "custom" });
  expect(ok.base.c10).toBe("#abcdef");
});

test("the Aegis preset uses the DESIGN.md tokens, and they read (WCAG 4.5:1)", () => {
  for (const s of ["dark", "light"] as const) {
    const t = tokensFor(DEFAULT_APPEARANCE, s);
    expect(t.surface).toBe(s === "dark" ? "#18181b" : "#ffffff");
    for (const [fg, bg] of [
      [t.ink, t.bg],
      [t.ink, t.surface],
      [t.ink, t["surface-2"]],
      [t.muted, t.bg],
      [t.muted, t.surface],
      [t.link, t.bg],
      [t.link, t.surface],
      [t.danger, t.bg],
      [t["accent-ink"], t.accent],
      [t["hover-ink"], t.hover],
    ] as const)
      expect(contrast(fg, bg), `${s}: ${fg} on ${bg}`).toBeGreaterThanOrEqual(4.5);
  }
  // custom colors on top of the preset fall back to the derived tokens
  expect(tokensFor({ preset: "aegis", base: { ...DEFAULT_APPEARANCE.base, c30: "#ff0000" } }, "light").surface).not.toBe("#ffffff");
});

test("a saved untouched aegis preset from before the graphite palette moves to the new base", async () => {
  const { parseAppearance, PRESETS } = await import("./theme");
  const old = {
    v: 1,
    style: "cgit",
    mode: "dark",
    preset: "aegis",
    base: { bgDark: "#090F22", bgLight: "#eef3fb", c30: "#8fb0ff", c10: "#1e3a8a" },
  };
  expect(parseAppearance(old)).toMatchObject({ preset: "aegis", style: "cgit", mode: "dark", base: PRESETS[0]!.base });
  // a custom navy background stays as the user chose it
  const custom = { ...old, preset: "custom" };
  expect(parseAppearance(custom).base.bgDark).toBe("#090f22");
});
