// /login/recovery-codes: generates the codes once on load and shows them (CSP forbids inline scripts).
// Click a code to copy it; copy all or download them as .txt. Leaving without either warns once.
import { post } from "./http.js";
import { toast } from "./toast.js";

const $ = (s) => document.querySelector(`[data-recovery-${s}]`);
const list = $("codes");
const continueLink = $("continue");
let kept = false;
const keep = () => {
  kept = true;
  $("unsaved").hidden = true;
  continueLink.textContent = "Já salvei os códigos";
};
/** The code with its dashes muted. */
const written = (code) => {
  const parts = code.split("-");
  return parts.flatMap((p, i) => (i ? [Object.assign(document.createElement("span"), { textContent: "-" }), p] : [p]));
};
const CHECK = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 6 9 17l-5-5"/></svg>';

/** Copies, or says why not: the user must know the codes are not in the clipboard. */
const copyText = (text) =>
  navigator.clipboard.writeText(text).then(
    () => true,
    () => {
      toast("error", "Não foi possível copiar.", { description: "Use o botão Baixar ou copie os códigos à mão." });
      return false;
    },
  );
/** Shows a green "done" state on a button for a moment, then puts its content back. */
const flash = (button, html, ms = 1600) => {
  if (button.classList.contains("ok")) return; // still showing it
  const original = button.innerHTML;
  button.classList.add("ok");
  button.innerHTML = html;
  setTimeout(() => {
    button.classList.remove("ok");
    button.innerHTML = original;
  }, ms);
};

try {
  const { codes } = await post("/me/recovery-codes", list.dataset.csrf);
  for (const code of codes) {
    const button = Object.assign(document.createElement("button"), { type: "button", title: "Copiar" });
    button.append(...written(code));
    button.addEventListener("click", async () => {
      if (await copyText(code)) flash(button, "Copiado", 1200);
    });
    const item = document.createElement("li");
    item.append(button);
    list.append(item);
  }
  list.hidden = false;
  $("actions").hidden = false;
  continueLink.setAttribute("aria-disabled", "false");
  continueLink.addEventListener("click", (e) => {
    if (kept || !$("unsaved").hidden) return;
    e.preventDefault();
    $("unsaved").hidden = false;
    continueLink.textContent = "Continuar sem salvar";
  });

  $("copy").addEventListener("click", async (e) => {
    const button = e.currentTarget; // null after the await: read it first
    if (!(await copyText(codes.join("\n")))) return;
    keep();
    flash(button, `${CHECK}<span>Copiado</span>`);
  });
  $("download").addEventListener("click", (e) => {
    const text = `Códigos de recuperação\nCada código entra uma única vez.\n\n${codes.join("\n")}\n`;
    const a = Object.assign(document.createElement("a"), {
      href: URL.createObjectURL(new Blob([text], { type: "text/plain;charset=utf-8" })),
      download: "codigos-de-recuperacao.txt",
    });
    a.click();
    URL.revokeObjectURL(a.href);
    keep();
    flash(e.currentTarget, `${CHECK}<span>Baixado</span>`);
  });
} catch (e) {
  $("error").textContent = e.message;
  $("error").hidden = false;
  continueLink.textContent = "Continuar";
  continueLink.setAttribute("aria-disabled", "false"); // nothing to save: let the user go on
}
