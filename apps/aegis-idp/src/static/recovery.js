// /login/recovery-codes: generates the codes once on load and shows them (CSP forbids inline scripts).
// Click a code to copy it; copy all or download them as .txt; "Continuar" unlocks once the user confirms they saved them.
import { post } from "./http.js";
import { toast } from "./toast.js";

const $ = (s) => document.querySelector(`[data-recovery-${s}]`);
const list = $("codes");
const continueLink = $("continue");
const CHECK =
  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 6 9 17l-5-5"/></svg>';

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
    const button = Object.assign(document.createElement("button"), { type: "button", textContent: code, title: "Copiar" });
    button.addEventListener("click", async () => {
      if (await copyText(code)) flash(button, "Copiado", 1200);
    });
    const item = document.createElement("li");
    item.append(button);
    list.append(item);
  }
  $("actions").hidden = false;
  $("saved").hidden = false;

  $("copy").addEventListener("click", async (e) => {
    const button = e.currentTarget; // null after the await: read it first
    if (await copyText(codes.join("\n"))) flash(button, `${CHECK}<span>Copiado</span>`);
  });
  $("download").addEventListener("click", (e) => {
    const text = `Códigos de recuperação\nCada código entra uma única vez.\n\n${codes.join("\n")}\n`;
    const a = Object.assign(document.createElement("a"), {
      href: URL.createObjectURL(new Blob([text], { type: "text/plain;charset=utf-8" })),
      download: "codigos-de-recuperacao.txt",
    });
    a.click();
    URL.revokeObjectURL(a.href);
    flash(e.currentTarget, `${CHECK}<span>Baixado</span>`);
  });
  $("saved")
    .querySelector("input")
    .addEventListener("change", (e) => continueLink.setAttribute("aria-disabled", String(!e.currentTarget.checked)));
} catch (e) {
  $("error").textContent = e.message;
  $("error").hidden = false;
  continueLink.setAttribute("aria-disabled", "false"); // nothing to save: let the user go on
}
