// Browser half of the passkey ceremonies on the Aegis SSR pages (/login, /login/stepup).
// External file because the CSP forbids inline scripts. Uses the native WebAuthn JSON helpers (no library).
import { post } from "./http.js";
import { showView } from "./page.js";
import { flashSignedIn, toast } from "./toast.js";

const supported = window.PublicKeyCredential && PublicKeyCredential.parseRequestOptionsFromJSON;

const create = async (options) =>
  (await navigator.credentials.create({ publicKey: PublicKeyCredential.parseCreationOptionsFromJSON(options) })).toJSON();
const get = async (options, signal) =>
  (await navigator.credentials.get({ publicKey: PublicKeyCredential.parseRequestOptionsFromJSON(options), signal })).toJSON();

const flows = {
  // one more passkey, from the Security page of the console
  async add(b) {
    const response = await create(await post("/me/passkeys/options", b.dataset.csrf));
    const label = document.getElementById(b.dataset.labelInput).value.trim() || "Chave de acesso";
    await post("/me/passkeys", b.dataset.csrf, { response, label });
    return { redirect: b.dataset.return };
  },
  async login(b, signal) {
    const response = await get(await post("/auth/passkey/options", b.dataset.csrf), signal);
    return post("/auth/passkey/verify", b.dataset.csrf, { response, return_to: b.dataset.return });
  },
  async stepup(b, signal) {
    const { mode, options } = await post("/auth/stepup/options", b.dataset.csrf);
    const response = mode === "register" ? await create(options) : await get(options, signal);
    const label = b.dataset.labelInput ? document.getElementById(b.dataset.labelInput).value.trim() : undefined;
    return post("/auth/stepup/verify", b.dataset.csrf, { response, return_to: b.dataset.return, ...(label ? { label } : {}) });
  },
};

/** WebAuthn errors come from the browser in English; API errors are already pt-BR (http.js). */
const browserError = {
  NotAllowedError: "Chave de acesso não confirmada.",
  InvalidStateError: "Esta chave de acesso já está cadastrada neste dispositivo.",
  SecurityError: "Este endereço não pode usar chaves de acesso.",
};
const NOT_ALLOWED = "O pedido foi cancelado ou o tempo acabou.";
const messageOf = (e) => browserError[e.name] ?? (e instanceof DOMException ? "Não foi possível usar a chave de acesso." : e.message);

/** Creating a passkey: the page stays, the result is a toast. */
async function createWith(b) {
  b.disabled = true;
  const id = toast("loading", "Aguardando a chave de acesso...", { description: "Siga o que o navegador pedir." });
  try {
    const { redirect } = await flows[b.dataset.passkey](b);
    toast("success", b.dataset.passkey === "add" ? "Chave de acesso criada." : "Confirmado.", { id });
    if (b.dataset.passkey !== "add") flashSignedIn("passkey");
    location.assign(redirect);
  } catch (e) {
    toast("error", messageOf(e), { id, description: e.name === "NotAllowedError" ? NOT_ALLOWED : undefined });
    b.disabled = false;
  }
}

const part = (name) => document.querySelector(`[data-passkey-${name}]`);
const paint = (waiting, title, text) => {
  part("title").textContent = title;
  part("text").textContent = text;
  part("icon").classList.toggle("wait", waiting);
  part("again").textContent = waiting ? "Pedir de novo" : "Tentar novamente";
  part("again").classList.toggle("secondary", waiting);
};
/** the request on screen: another one, or leaving the view, cancels it */
let current;
/** Using a passkey: its own view, which waits, offers to ask again, and leads back to the other ways. */
async function useWith(b) {
  current?.abort();
  const mine = new AbortController();
  current = mine;
  paint(true, "Confirme no seu dispositivo", "Use a digital, o rosto, o PIN ou a sua chave de segurança.");
  showView("passkey");
  try {
    const { redirect } = await flows[b.dataset.passkey](b, mine.signal);
    if (current !== mine) return;
    flashSignedIn("passkey");
    location.assign(redirect);
  } catch (e) {
    if (current !== mine) return; // replaced or left: not an error
    if (e.name === "NotAllowedError") paint(false, "Chave de acesso não confirmada", NOT_ALLOWED);
    else paint(false, "Não foi possível confirmar", messageOf(e));
  }
}

let last;
for (const b of document.querySelectorAll("[data-passkey]")) {
  if (!supported) {
    b.disabled = true;
    b.title = "Este navegador não aceita chaves de acesso";
    continue;
  }
  const creates = b.dataset.passkey === "add" || "labelInput" in b.dataset;
  b.addEventListener("click", () => {
    last = b;
    return creates ? createWith(b) : useWith(b);
  });
}
part("again")?.addEventListener("click", () => useWith(last));
for (const b of document.querySelectorAll('[data-view="passkey"] [data-show-view]'))
  b.addEventListener("click", () => {
    current?.abort();
    current = undefined;
  });
