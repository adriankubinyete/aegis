// /invite#<token>: the token lives in the URL fragment, which browsers never send to servers.
// It is moved to sessionStorage (and out of the address bar) so it survives the sign-in round trip.
import { post } from "./http.js";
import "./page.js";

const KEY = "aegis.invite";
const $ = (s) => document.querySelector(`[data-invite-${s}]`);
const root = document.querySelector("[data-invite]");
const csrf = root.dataset.csrf;

if (location.hash.length > 1) {
  sessionStorage.setItem(KEY, decodeURIComponent(location.hash.slice(1)));
  history.replaceState(null, "", location.pathname + location.search);
}
const token = sessionStorage.getItem(KEY);

const status = (text) => ($("status").textContent = text);
const fail = (msg) => {
  $("error").textContent = msg;
  $("error").hidden = false;
};
/** The end: says what happened and, with `next`, goes there by itself after a moment (the link is there too). */
const done = (text, next) => {
  sessionStorage.removeItem(KEY);
  for (const s of ["new", "accept", "signin", "switch"]) $(s).hidden = true;
  $("title").textContent = "Pronto";
  status(text);
  if (!next) return;
  Object.assign($("next"), { href: next.href, textContent: next.label, hidden: false });
  setTimeout(() => location.assign(next.href), 1500);
};
// an invitation from an application goes on in that app (Aegis does not know its address); the others, in the console
const CONSOLE = { href: "/console/", label: "Abrir o console" };
const SIGN_IN = { href: `/login?return_to=${encodeURIComponent("/console/")}`, label: "Entrar no console" };
const accept = async (body, button) => {
  button.disabled = true;
  $("error").hidden = true;
  try {
    await post("/invitations/accept", csrf, { token, ...body });
    return true;
  } catch (e) {
    fail(e.message);
    return false;
  } finally {
    button.disabled = false;
  }
};

async function main() {
  if (!token) return status("Este link está incompleto. Abra o link do convite de novo, exatamente como você recebeu.");
  let p;
  try {
    p = await post("/invitations/preview", csrf, { token });
  } catch (e) {
    sessionStorage.removeItem(KEY);
    return status(e.message);
  }
  $("title").textContent = `Entrar em ${p.orgName}`;
  const ROLE = { OWNER: "dono", ADMIN: "administrador", MEMBER: "membro" };
  const as = `${p.email} foi convidado para ${p.orgName} como ${ROLE[p.orgRole] ?? p.orgRole.toLowerCase()}.`;

  if (!p.hasAccount) {
    status(`${as} Crie sua conta.`);
    const form = $("new");
    form.hidden = false;
    form.addEventListener("submit", async (ev) => {
      ev.preventDefault();
      const f = new FormData(form);
      if (f.get("password") !== f.get("password2")) return fail("As senhas não são iguais.");
      const ok = await accept({ name: String(f.get("name")).trim(), password: f.get("password") }, form.querySelector("button"));
      if (ok)
        p.fromApp
          ? done(`Conta criada para ${p.email}. Entre pelo aplicativo para o qual você foi convidado.`)
          : done(`Conta criada para ${p.email}. Abrindo a entrada do console…`, SIGN_IN);
    });
  } else if (p.needsActivation) {
    status(
      `${as} Sua conta ainda não foi ativada. Abra primeiro o link de ativação que você recebeu, ou peça um em "Esqueci minha senha", e depois volte a este convite.`,
    );
    $("forgot").hidden = false;
  } else if (p.signedInAs === p.email) {
    status(as);
    const b = $("accept");
    b.hidden = false;
    b.addEventListener("click", async () => {
      if (await accept({}, b))
        p.fromApp
          ? done(`${p.email} agora faz parte de ${p.orgName}. Continue pelo aplicativo.`)
          : done(`${p.email} agora faz parte de ${p.orgName}. Abrindo o console…`, CONSOLE);
    });
  } else if (p.signedInAs) {
    status(`${as} Este navegador está conectado como ${p.signedInAs}. Saia e entre como ${p.email}.`);
    const b = $("switch");
    b.hidden = false;
    b.addEventListener("click", async () => {
      b.disabled = true;
      await fetch("/admin/session", { method: "DELETE", credentials: "same-origin", headers: { "x-csrf-token": csrf } });
      location.assign($("signin").href);
    });
  } else {
    status(`${as} Entre como ${p.email} para aceitar.`);
    $("signin").hidden = false;
  }
}
main();
