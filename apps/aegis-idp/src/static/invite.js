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
/** Nothing left to do here: the page without its card. */
const end = (title, text) => {
  root.hidden = true;
  const page = $("end");
  page.querySelector("h1").textContent = title;
  page.querySelector("p").textContent = text;
  page.hidden = false;
};
const gone = () => end("Convite inválido ou expirado", "Solicite um novo convite à sua empresa.");
const note = (text) => {
  $("note").textContent = text;
  $("note").hidden = false;
};
/** The end: says what happened and, with `next`, goes there by itself after a moment (the link is there too). */
const done = (text, next) => {
  sessionStorage.removeItem(KEY);
  for (const s of ["new", "accept", "signin", "switch", "note"]) $(s).hidden = true;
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
  if (!token) return gone();
  let p;
  try {
    p = await post("/invitations/preview", csrf, { token });
  } catch (e) {
    // anything else (too many tries, no network) may pass: the token stays for a reload
    if (!["invitation_invalid", "validation_error"].includes(e.code)) return end("Não foi possível abrir o convite", e.message);
    sessionStorage.removeItem(KEY);
    return gone();
  }
  $("title").textContent = `Convite para ${p.orgName}`;
  const ROLE = { OWNER: "dono", ADMIN: "administrador", MEMBER: "membro" };
  status(`${p.email}, como ${ROLE[p.orgRole] ?? p.orgRole.toLowerCase()}`);
  if (p.orgIcon) $("icon").src = p.orgIcon;
  else $("initial").textContent = [...p.orgName][0].toUpperCase();
  $(p.orgIcon ? "icon" : "initial").hidden = false;

  if (!p.hasAccount) {
    const form = $("new");
    form.hidden = false;
    form.addEventListener("submit", async (ev) => {
      ev.preventDefault();
      const f = new FormData(form);
      if (f.get("password") !== f.get("password2")) return fail("As senhas não são iguais.");
      const ok = await accept({ name: String(f.get("name")).trim(), password: f.get("password") }, form.querySelector("button"));
      if (ok) p.fromApp ? done("Conta criada. Entre pelo aplicativo.") : done("Conta criada. Abrindo o console…", SIGN_IN);
    });
  } else if (p.needsActivation) {
    note(
      'Sua conta ainda não foi ativada. Abra o link de ativação que você recebeu, ou solicite um em "Esqueci minha senha", e volte a este convite.',
    );
    $("forgot").hidden = false;
  } else if (p.signedInAs === p.email) {
    const b = $("accept");
    b.hidden = false;
    b.addEventListener("click", async () => {
      if (await accept({}, b))
        p.fromApp ? done("Convite aceito. Continue pelo aplicativo.") : done("Convite aceito. Abrindo o console…", CONSOLE);
    });
  } else if (p.signedInAs) {
    note(`Este navegador está conectado como ${p.signedInAs}. Saia e entre com a conta convidada.`);
    const b = $("switch");
    b.hidden = false;
    b.addEventListener("click", async () => {
      b.disabled = true;
      await fetch("/admin/session", { method: "DELETE", credentials: "same-origin", headers: { "x-csrf-token": csrf } });
      location.assign($("signin").href);
    });
  } else {
    $("signin").hidden = false;
  }
}
main();
