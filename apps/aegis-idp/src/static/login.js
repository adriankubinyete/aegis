// /login: with JS the password form posts with fetch and shows an error under the password; the server answers JSON
// ({ redirect }) and the page follows it. Without JS it is a plain form post (the server redirects).
// External file because the CSP forbids inline scripts.
import { errorText } from "./http.js";
import "./page.js";
import { flashSignedIn } from "./toast.js";

const form = document.querySelector("[data-login-form]");
const button = form?.querySelector('button[type="submit"]');
const error = document.querySelector("[data-login-error]");
const reset = () => {
  button.disabled = false;
  button.textContent = "Entrar";
};
const fail = (message, wrong) => {
  error.textContent = message;
  error.hidden = !message;
  if (wrong) form.password.setAttribute("aria-invalid", "true");
  else form.password.removeAttribute("aria-invalid");
};

form?.addEventListener("submit", async (e) => {
  e.preventDefault();
  if (button.disabled) return; // no double submit
  button.disabled = true;
  button.textContent = "Entrando...";
  fail("");
  try {
    const r = await fetch("/login", {
      method: "POST",
      credentials: "same-origin",
      headers: { accept: "application/json" },
      body: new URLSearchParams(new FormData(form)),
    });
    const data = await r.json().catch(() => null);
    if (!r.ok || !data?.redirect) {
      fail(r.status === 401 ? "Usuário ou senha incorretos." : errorText(r.status, data?.error), r.status === 401);
      reset();
      form.password.select();
      return;
    }
    if (!data.redirect.startsWith("/login/stepup")) flashSignedIn("password");
    location.assign(data.redirect);
  } catch {
    fail("Sem conexão com o servidor. Tente de novo.");
    reset();
  }
});
// back/forward cache: a page restored after navigating away must not keep a disabled button
window.addEventListener("pageshow", (e) => {
  if (e.persisted && form) reset();
});
