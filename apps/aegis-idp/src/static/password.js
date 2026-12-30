// /password#<token>: activates an account or resets its password. The token lives in the URL fragment, which browsers
// never send to servers, and leaves the address bar at once. It is kept only in this page's memory.
import { post } from "./http.js";
import "./page.js";

const root = document.querySelector("[data-password]");
const $ = (s) => document.querySelector(`[data-password-${s}]`);
const { csrf } = root.dataset;
const token = location.hash.slice(1);
if (token) history.replaceState(null, "", location.pathname + location.search);

const status = (text) => ($("status").textContent = text);
const fail = (text) => {
  $("error").textContent = text;
  $("error").hidden = !text;
};
/** Nothing to do here: the page without its card. */
const end = (title, text) => {
  root.hidden = true;
  const page = $("end");
  page.querySelector("h1").textContent = title;
  page.querySelector("p").textContent = text;
  page.hidden = false;
};
const gone = () => end("Link inválido ou expirado", "Este link não pode mais ser utilizado.");

async function main() {
  if (!token) return gone();
  let p;
  try {
    p = await post("/password/preview", csrf, { token });
  } catch (e) {
    if (["link_invalid", "validation_error"].includes(e.code)) return gone(); // or a link cut short
    $("again").hidden = true; // too many tries, no network: the link may still be good
    return end("Não foi possível abrir o link", e.message);
  }
  const activate = p.kind === "activate";
  $("title").textContent = activate ? "Ativar conta" : "Nova senha";
  status(activate ? `Olá, ${p.name}. Escolha a senha da conta ${p.email}.` : `Escolha a nova senha da conta ${p.email}.`);
  $("user").value = p.email; // so a password manager saves it under the right account
  const form = $("form");
  form.hidden = false;
  form.password.focus();
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    fail("");
    if (form.password.value !== form.password2.value) return fail("As senhas não são iguais.");
    const button = form.querySelector("button");
    button.disabled = true;
    try {
      await post("/password/redeem", csrf, { token, password: form.password.value });
      form.hidden = true;
      $("title").textContent = "Pronto";
      status(
        activate ? "Sua conta está ativa. Entre com a senha que você escolheu." : "Senha trocada. Você saiu de todos os dispositivos.",
      );
      $("login").hidden = false;
    } catch (err) {
      fail(err.message);
    } finally {
      button.disabled = false;
    }
  });
}
main();
