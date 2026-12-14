// Paints the saved appearance before React loads (no flash of the default colors).
// External file, not inline: the IdP's CSP allows only 'self' scripts. Written by src/appearance.tsx.
(() => {
  try {
    const p = JSON.parse(localStorage.getItem("aegis.appearance") || "null");
    if (!p?.dark || !p.light) return;
    const dark = p.mode === "dark" || (p.mode === "system" && matchMedia("(prefers-color-scheme: dark)").matches);
    const root = document.documentElement;
    for (const [k, v] of Object.entries(dark ? p.dark : p.light)) root.style.setProperty(k, v);
    root.style.colorScheme = dark ? "dark" : "light";
    root.dataset.style = p.style;
  } catch {}
})();
