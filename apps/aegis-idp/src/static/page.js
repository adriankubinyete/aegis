// What the sign-in pages share: show the password, the Caps Lock warning, one box per character of a code, and the views
// of a card. Imported by the script of each page, always by this same address: it must run once.
import { formatRecoveryCode, isWholeRecoveryCode } from "./recovery-code.js";

const svg = (d) => `<svg viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;
const EYE = svg('<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/>');
const EYE_OFF = svg('<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z"/><path d="M4 4l16 16"/>');

for (const input of document.querySelectorAll(".in > input[type=password]")) {
  const eye = Object.assign(document.createElement("button"), { type: "button", className: "eye", innerHTML: EYE });
  const label = () => eye.setAttribute("aria-label", input.type === "password" ? "Mostrar senha" : "Ocultar senha");
  label();
  eye.addEventListener("click", () => {
    const show = input.type === "password";
    input.type = show ? "text" : "password";
    eye.innerHTML = show ? EYE_OFF : EYE;
    label();
  });
  // never sent (nor offered to be saved) as plain text
  input.form?.addEventListener("submit", () => {
    if (input.type === "text") eye.click();
  });
  input.parentElement.classList.add("has-eye");
  input.after(eye);

  const caps = Object.assign(document.createElement("p"), { className: "msg caps", hidden: true, textContent: "Caps Lock está ligado." });
  caps.setAttribute("role", "status");
  input.parentElement.after(caps);
  for (const type of ["keydown", "keyup"])
    input.addEventListener(type, (e) => {
      if (e.getModifierState) caps.hidden = !e.getModifierState("CapsLock");
    });
  input.addEventListener("blur", () => {
    caps.hidden = true;
  });
}

// a recovery code: one field, the dashes come by themselves. A full code is sent by itself
for (const input of document.querySelectorAll("input.recovery"))
  input.addEventListener("input", (e) => {
    const v = formatRecoveryCode(input.value);
    if (v !== input.value) {
      // the caret stays after the same character, not after the same position
      const before = formatRecoveryCode(input.value.slice(0, input.selectionStart)).length;
      input.value = v;
      input.setSelectionRange(before, before);
    }
    if (v) codeError(input.form, "");
    if (isWholeRecoveryCode(v) && !e.inputType?.startsWith("delete")) input.form.requestSubmit();
  });

// a code: the real input is over the boxes, transparent; they only draw what it holds. A full code is sent by itself
for (const box of document.querySelectorAll("[data-code]")) {
  const input = box.querySelector("input");
  const size = Number(box.dataset.code);
  const clean = size === 6 ? (v) => v.replace(/\D/g, "") : (v) => v.toUpperCase().replace(/[^0-9A-Z]/g, "");
  const slots = Array.from({ length: size }, () => {
    const i = document.createElement("i");
    i.setAttribute("aria-hidden", "true");
    return i;
  });
  box.append(...slots);
  box.classList.add("on");
  const draw = () => {
    const on = document.activeElement === input;
    const { value, selectionStart: from, selectionEnd: to } = input;
    slots.forEach((s, k) => {
      s.textContent = value[k] ?? "";
      s.classList.toggle("sel", on && to > from && k >= from && k < to);
      s.classList.toggle("at", on && to === from && k === Math.min(from, size - 1));
    });
  };
  input.addEventListener("input", () => {
    const v = clean(input.value).slice(0, size);
    if (v !== input.value) input.value = v;
    if (v) codeError(input.form, "");
    draw();
    if (v.length === size) input.form.requestSubmit();
  });
  // the boxes do not line up with the hidden text: a click goes to the end
  input.addEventListener("pointerup", () => {
    if (input.selectionStart === input.selectionEnd) input.setSelectionRange(size, size);
  });
  for (const type of ["focus", "blur"]) input.addEventListener(type, draw);
  document.addEventListener("selectionchange", draw);
  draw();
}

/** The error under a code, which goes empty to be typed again; "" takes it away. */
export function codeError(form, message) {
  const input = form.elements.code;
  const text = form.querySelector("[data-code-error]");
  text.textContent = message;
  text.hidden = !message;
  input.closest(".code")?.classList.toggle("bad", !!message);
  if (!message) return input.removeAttribute("aria-invalid");
  input.setAttribute("aria-invalid", "true");
  input.value = "";
  input.focus();
  input.dispatchEvent(new Event("input")); // draws the empty boxes
}

/** The views of a card: one at a time. */
export function showView(name) {
  for (const v of document.querySelectorAll("[data-view]")) v.hidden = v.dataset.view !== name;
  const view = `[data-view="${name}"]`;
  document.querySelector(`${view} input:not([type=hidden]), ${view} button`)?.focus();
}
for (const b of document.querySelectorAll("[data-show-view]")) b.addEventListener("click", () => showView(b.dataset.showView));
