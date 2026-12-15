// /login: with JS the password form posts with fetch and shows loading, then success or error, as a toast; the server
// answers JSON ({ redirect }) and the page follows it. Without JS it is a plain form post (the server redirects).
// External file because the CSP forbids inline scripts.
import { errorText } from "./http.js";
import { flashSignedIn, toast } from "./toast.js";

const form = document.querySelector("[data-login-form]");
const button = form?.querySelector('button[type="submit"]');
const reset = () => {
  button.disabled = false;
  button.textContent = "Entrar";
};

form?.addEventListener("submit", async (e) => {
  e.preventDefault();
  button.disabled = true; // no double submit
  button.textContent = "Entrando...";
  const id = toast("loading", "Entrando...");
  try {
    const r = await fetch("/login", {
      method: "POST",
      credentials: "same-origin",
      headers: { accept: "application/json" },
      body: new URLSearchParams(new FormData(form)),
    });
    const data = await r.json().catch(() => null);
    if (!r.ok || !data?.redirect) {
      toast("error", r.status === 401 ? "Usuário ou senha incorretos." : errorText(r.status, data?.error), { id });
      reset();
      form.password.select();
      return;
    }
    if (data.redirect.startsWith("/login/stepup")) {
      toast("success", "Senha confirmada.", { id, description: "Agora, o segundo fator." });
    } else {
      toast("success", "Login feito.", { id });
      flashSignedIn("password");
    }
    location.assign(data.redirect);
  } catch {
    toast("error", "Sem conexão com o servidor. Tente de novo.", { id });
    reset();
  }
});
// back/forward cache: a page restored after navigating away must not keep a disabled button
window.addEventListener("pageshow", (e) => {
  if (e.persisted && form) reset();
});
