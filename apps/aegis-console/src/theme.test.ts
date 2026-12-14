import { expect, test } from "bun:test";
import { contrast, DEFAULT_APPEARANCE, deriveTokens, PRESETS, parseAppearance } from "./theme";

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
