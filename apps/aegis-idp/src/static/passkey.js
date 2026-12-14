// Browser half of the passkey ceremonies on the Aegis SSR pages (/login, /login/stepup).
// External file because the CSP forbids inline scripts. Uses the native WebAuthn JSON helpers (no library).
const supported = window.PublicKeyCredential && PublicKeyCredential.parseRequestOptionsFromJSON;

async function post(url, csrf, body) {
  const r = await fetch(url, {
    method: "POST",
    credentials: "same-origin",
    headers: { "x-csrf-token": csrf, ...(body ? { "content-type": "application/json" } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await r.json().catch(() => null);
  if (!r.ok) throw new Error(data?.error?.message ?? `Request failed (${r.status})`);
  return data;
}
const create = async (options) =>
  (await navigator.credentials.create({ publicKey: PublicKeyCredential.parseCreationOptionsFromJSON(options) })).toJSON();
const get = async (options) =>
  (await navigator.credentials.get({ publicKey: PublicKeyCredential.parseRequestOptionsFromJSON(options) })).toJSON();

const flows = {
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

const errorBox = document.querySelector("[data-passkey-error]");
for (const b of document.querySelectorAll("[data-passkey]")) {
  if (!supported) {
    b.disabled = true;
    b.textContent = "Passkeys are not supported in this browser";
    continue;
  }
  b.addEventListener("click", async () => {
    b.disabled = true;
    errorBox.hidden = true;
    try {
      location.assign((await flows[b.dataset.passkey](b)).redirect);
    } catch (e) {
      errorBox.textContent = e.name === "NotAllowedError" ? "The passkey request was cancelled or timed out." : e.message;
      errorBox.hidden = false;
      b.disabled = false;
    }
  });
}
