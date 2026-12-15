// How the person last interacted: "pointer" (mouse, touch, pen) or "keyboard", on <html data-modality>. The focus
// ring shows only for keyboard use. Needed because some components (Radix tabs, menus) move focus from code on a
// click, and browsers then treat that focus as "visible" and draw the ring after a plain mouse click.
const IGNORED = new Set(["Shift", "Control", "Alt", "Meta", "CapsLock"]);

export function trackInputModality(root: HTMLElement = document.documentElement) {
  const set = (m: "pointer" | "keyboard") => {
    if (root.dataset.modality !== m) root.dataset.modality = m;
  };
  window.addEventListener("pointerdown", () => set("pointer"), { capture: true, passive: true });
  window.addEventListener("keydown", (e) => !IGNORED.has(e.key) && set("keyboard"), { capture: true });
}
