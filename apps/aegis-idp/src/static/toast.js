// Toasts on the IdP pages, in the console's look: loading, then success or error in the same place.
// Text goes in with textContent (never HTML). Loading stays until its result
// replaces it; an error leaves after 10 s and the others after 4 s, as in the console. Hover pauses the time.

const ICONS = {
  loading: '<svg viewBox="0 0 24 24" class="spin"><path d="M21 12a9 9 0 1 1-6.2-8.6"/></svg>',
  success: '<svg viewBox="0 0 24 24"><path d="M20 6 9 17l-5-5"/></svg>',
  error: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="m15 9-6 6M9 9l6 6"/></svg>',
  warning: '<svg viewBox="0 0 24 24"><path d="M12 3 2 21h20Z"/><path d="M12 10v4M12 18h.01"/></svg>',
};
const CLOSE = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M18 6 6 18M6 6l12 12"/></svg>';
const MS = { success: 4000, warning: 4000, error: 10_000 };
let box;
const host = () => {
  if (!box) {
    box = Object.assign(document.createElement("div"), { className: "toasts" });
    box.setAttribute("aria-live", "polite");
    document.body.append(box);
  }
  return box;
};

const dismiss = (el) => {
  el.classList.add("out");
  el._timer = setTimeout(() => el.remove(), 150);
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
  const close = Object.assign(document.createElement("button"), { type: "button", className: "t-close", innerHTML: CLOSE });
  close.setAttribute("aria-label", "Fechar");
  close.addEventListener("click", () => dismiss(el));
  el.append(icon, body, close);
  if (MS[tone]) {
    el.style.setProperty("--ms", `${MS[tone]}ms`);
    const bar = Object.assign(document.createElement("span"), { className: "t-bar", innerHTML: "<i></i>" });
    bar.setAttribute("aria-hidden", "true");
    bar.addEventListener("animationend", () => dismiss(el));
    el.append(bar);
  }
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
