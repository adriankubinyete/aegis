// /login: the password form posts natively; its button is disabled while the request runs (no double submit).
// External file because the CSP forbids inline scripts.
const form = document.querySelector("[data-login-form]");
form?.addEventListener("submit", () => {
  const button = form.querySelector('button[type="submit"]');
  button.disabled = true;
  button.textContent = "Entrando...";
});
// back/forward cache: a page restored after navigating away must not keep a disabled button
window.addEventListener("pageshow", (e) => {
  if (!e.persisted || !form) return;
  const button = form.querySelector('button[type="submit"]');
  button.disabled = false;
  button.textContent = "Entrar";
});
