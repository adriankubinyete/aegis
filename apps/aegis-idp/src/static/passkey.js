// Browser half of the passkey ceremonies on the Aegis SSR pages (/login, /login/stepup).
// External file because the CSP forbids inline scripts. Uses the native WebAuthn JSON helpers (no library).
import { post } from "./http.js";
import { flashSignedIn, toast } from "./toast.js";

const supported = window.PublicKeyCredential && PublicKeyCredential.parseRequestOptionsFromJSON;

const create = async (options) =>
  (await navigator.credentials.create({ publicKey: PublicKeyCredential.parseCreationOptionsFromJSON(options) })).toJSON();
const get = async (options) =>
  (await navigator.credentials.get({ publicKey: PublicKeyCredential.parseRequestOptionsFromJSON(options) })).toJSON();

const flows = {
  // one more passkey, from the Security page of the console
  async add(b) {
    const response = await create(await post("/me/passkeys/options", b.dataset.csrf));
    const label = document.getElementById(b.dataset.labelInput).value.trim() || "Chave de acesso";
    await post("/me/passkeys", b.dataset.csrf, { response, label });
    return { redirect: b.dataset.return };
  },
  async login(b) {
    const response = await get(await post("/auth/passkey/options", b.dataset.csrf));
    return post("/auth/passkey/verify", b.dataset.csrf, { response, return_to: b.dataset.return });
  },
  async stepup(b) {
    const { mode, options } = await post("/auth/stepup/options", b.dataset.csrf);
    const response = mode === "register" ? await create(options) : await get(options);
    const label = b.dataset.labelInput ? document.getElementById(b.dataset.labelInput).value.trim() : undefined;
    return post("/auth/stepup/verify", b.dataset.csrf, { response, return_to: b.dataset.return, ...(label ? { label } : {}) });
  },
};

const NOT_ALLOWED = "O pedido foi cancelado, o tempo acabou ou já havia outro aberto.";
/** WebAuthn errors come from the browser in English; API errors are already pt-BR (http.js). */
const browserError = {
  NotAllowedError: "Chave de acesso não confirmada.",
  InvalidStateError: "Esta chave de acesso já está cadastrada neste dispositivo.",
  SecurityError: "Este endereço não pode usar chaves de acesso.",
};
for (const b of document.querySelectorAll("[data-passkey]")) {
  if (!supported) {
    b.disabled = true;
    b.textContent = "Este navegador não aceita chaves de acesso";
    continue;
  }
  b.addEventListener("click", async () => {
    b.disabled = true;
    const id = toast("loading", "Aguardando a chave de acesso...", { description: "Siga o que o navegador pedir." });
    try {
      const { redirect } = await flows[b.dataset.passkey](b);
      const done = { login: "Login feito.", add: "Chave de acesso criada." };
      toast("success", done[b.dataset.passkey] ?? "Confirmado.", { id });
      if (b.dataset.passkey !== "add") flashSignedIn("passkey");
      location.assign(redirect);
    } catch (e) {
      toast("error", browserError[e.name] ?? (e instanceof DOMException ? "Não foi possível usar a chave de acesso." : e.message), {
        id,
        description: e.name === "NotAllowedError" ? NOT_ALLOWED : undefined,
      });
      b.disabled = false;
    }
  });
}
