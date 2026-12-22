// /login/stepup: authenticator app (TOTP) enrollment and codes, and recovery codes. Passkeys are in passkey.js.
import { post } from "./http.js";
import { codeError } from "./page.js";
import { flashSignedIn, toast } from "./toast.js";

/** Errors outside the code forms (authenticator setup) are toasts; an empty message is ignored. */
const show = (msg) => {
  if (msg) toast("error", msg);
};

const setup = document.querySelector("[data-totp-setup]");
setup?.addEventListener("click", async () => {
  setup.disabled = true;
  show("");
  try {
    const { qrSvg, secret } = await post("/me/totp/setup", setup.dataset.csrf);
    document.querySelector("[data-totp-qr]").src = `data:image/svg+xml;base64,${btoa(qrSvg)}`;
    document.querySelector("[data-totp-secret]").textContent = secret.replace(/(.{4})/g, "$1 ").trim();
    document.querySelector("[data-totp-enroll]").hidden = false;
    document.querySelector("[data-totp-form]").hidden = false;
    // on the sign-in step the choices go away with it; on the Security page only the button
    (setup.closest("[data-enroll-ways]") ?? setup).hidden = true;
    document.getElementById("code").focus();
  } catch (e) {
    show(e.message);
    setup.disabled = false;
  }
});

const google = document.querySelector("[data-google-connect]");
google?.addEventListener("click", async () => {
  google.disabled = true;
  try {
    location.assign((await post("/me/google", google.dataset.csrf)).redirect);
  } catch (e) {
    show(e.message);
    google.disabled = false;
  }
});

/** A form whose `code` field is posted to `url`; on success the browser follows the returned redirect. */
function codeForm(selector, url, method) {
  const form = document.querySelector(selector);
  const button = form?.querySelector('button[type="submit"]');
  const label = button?.textContent;
  form?.addEventListener("submit", async (ev) => {
    ev.preventDefault();
    if (button.disabled) return; // the last digit sends it, and so may Enter
    button.disabled = true;
    button.textContent = "Verificando...";
    try {
      const r = await post(url, form.dataset.csrf, { code: form.elements.code.value, return_to: form.dataset.return });
      if (!("add" in form.dataset)) flashSignedIn(method); // adding one is not signing in
      location.assign(r.redirect);
    } catch (e) {
      codeError(form, e.message);
      button.disabled = false;
      button.textContent = label;
    }
  });
}

codeForm("[data-totp-form]", "/auth/stepup/totp", "totp");
codeForm("[data-recovery-form]", "/auth/stepup/recovery", "recovery");
