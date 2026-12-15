// Toasts on the IdP pages, in the console's look: loading, then success or error in the same place.
// Text goes in with textContent (never HTML). An error stays until closed; the others leave after 4 s.

const ICONS = {
  loading: '<svg viewBox="0 0 24 24" class="spin"><path d="M21 12a9 9 0 1 1-6.2-8.6"/></svg>',
  success: '<svg viewBox="0 0 24 24"><path d="M20 6 9 17l-5-5"/></svg>',
  error: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="m15 9-6 6M9 9l6 6"/></svg>',
  warning: '<svg viewBox="0 0 24 24"><path d="M12 3 2 21h20Z"/><path d="M12 10v4M12 18h.01"/></svg>',
};
const MS = 4000;
let box;
const host = () => {
  if (!box) {
    box = Object.assign(document.createElement("div"), { className: "toasts" });
    box.setAttribute("aria-live", "polite");
    document.body.append(box);
  }
  return box;
};

/**
 * Shows a toast, or replaces the one with `id` (a loading toast becoming its result). Returns its id.
 * tone: "loading" | "success" | "error" | "warning".
 */
export function toast(tone, title, { description, id } = {}) {
  let el = id && document.getElementById(id);
  if (!el) {
    el = Object.assign(document.createElement("div"), { id: id || `t${Math.random().toString(36).slice(2)}` });
    host().append(el);
  }
  clearTimeout(el._timer);
  el.className = `toast ${tone}`;
  el.setAttribute("role", tone === "error" ? "alert" : "status");
  el.replaceChildren();
  const icon = Object.assign(document.createElement("span"), { className: "t-icon", innerHTML: ICONS[tone] ?? "" });
  const body = document.createElement("div");
  body.append(Object.assign(document.createElement("b"), { textContent: title }));
  if (description) body.append(Object.assign(document.createElement("p"), { textContent: description }));
  const close = Object.assign(document.createElement("button"), { type: "button", className: "t-close", textContent: "×" });
  close.setAttribute("aria-label", "Fechar");
  close.addEventListener("click", () => el.remove());
  el.append(icon, body, close);
  if (tone === "success" || tone === "warning") el._timer = setTimeout(() => el.remove(), MS);
  return el.id;
}

/** Tells the console a sign-in just finished, so it greets with a success toast (same origin, sessionStorage). */
export function flashSignedIn(method) {
  try {
    sessionStorage.setItem("aegis.flash", JSON.stringify({ kind: "signed-in", method }));
  } catch {}
}

// a server-rendered error (the page without JS has it inline): show it as a toast and drop the inline copy
for (const el of document.querySelectorAll("[data-toast-error]")) {
  toast("error", el.textContent.trim());
  el.remove();
}
