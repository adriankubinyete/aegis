// The console's appearance on the IdP pages (same origin, same localStorage key "aegis.appearance", written by the
// console's Appearance page). Classic script in <head>: it paints before the page shows, so there is no flash.
// No saved choice (first visit, another browser): the page keeps its default look, which follows the system.
// The stored value is untrusted: only known style names, and only CSS colors are copied.

(() => {
  /** console token -> IdP tokens */
  const MAP = {
    "--background": ["--bg"],
    "--surface": ["--card"],
    "--foreground": ["--text", "--label"],
    "--muted-foreground": ["--muted"],
    "--border": ["--line", "--field"],
    "--primary": ["--accent"],
    "--primary-foreground": ["--accent-text"],
    "--surface-2": ["--soft"],
    "--link": ["--link"],
  };
  const STATUS = {
    dark: { "--err": "#ff7a6e", "--err-bg": "#3a1414", "--ok": "#86efac", "--ok-bg": "#12301d" },
    light: { "--err": "#b4231a", "--err-bg": "#fdecea", "--ok": "#166534", "--ok-bg": "#ecfdf3" },
  };
  const COLOR = /^(#[0-9a-f]{3,8}|[a-z-]+\([^;{}]*\))$/i;
  const color = (v) => (typeof v === "string" && COLOR.test(v.trim()) ? v.trim() : null);

  function read() {
    try {
      const p = JSON.parse(localStorage.getItem("aegis.appearance") || "null");
      return p?.dark && p.light ? p : null;
    } catch {
      return null;
    }
  }

  /** Copies each console color to its IdP names. */
  function copyColors(root, vars) {
    for (const [from, to] of Object.entries(MAP)) {
      const v = color(vars[from]);
      if (!v) continue;
      for (const t of to) root.style.setProperty(t, v);
    }
  }

  function paint(root, vars, dark) {
    copyColors(root, vars);
    const ring = color(vars["--ring"]);
    if (ring) root.style.setProperty("--ring", `color-mix(in srgb, ${ring} 35%, transparent)`);
    // status colors follow the chosen scheme, not the system's
    for (const [k, v] of Object.entries(STATUS[dark ? "dark" : "light"])) root.style.setProperty(k, v);
    root.style.colorScheme = dark ? "dark" : "light";
  }

  /** The logo follows the chosen scheme too (the <picture> alone would follow the system). */
  function swapLogo(dark) {
    for (const pic of document.querySelectorAll(".brand picture, .by picture")) {
      pic.querySelector("source")?.remove();
      pic.querySelector("img").src = `/static/brand/logo-horizontal-${dark ? "escuro" : "claro"}.svg`;
    }
  }

  const p = read();
  if (p) {
    const dark = p.mode === "dark" || (p.mode === "system" && matchMedia("(prefers-color-scheme: dark)").matches);
    const root = document.documentElement;
    paint(root, dark ? p.dark : p.light, dark);
    if (p.style === "cgit" || p.style === "modern") root.dataset.style = p.style;
    document.addEventListener("DOMContentLoaded", () => swapLogo(dark));
  }
})();
