// Authenticator app (TOTP) on /login/stepup: enrollment (QR code) and code confirmation.
import { post } from "./http.js";

const errorBox = document.querySelector("[data-passkey-error]");
const show = (msg) => {
  errorBox.textContent = msg;
  errorBox.hidden = !msg;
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
    setup.hidden = true;
    document.getElementById("code").focus();
  } catch (e) {
    show(e.message);
    setup.disabled = false;
  }
});

const form = document.querySelector("[data-totp-form]");
form?.addEventListener("submit", async (ev) => {
  ev.preventDefault();
  const button = form.querySelector("button");
  button.disabled = true;
  show("");
  try {
    const r = await post("/auth/stepup/totp", form.dataset.csrf, { code: form.code.value, return_to: form.dataset.return });
    location.assign(r.redirect);
  } catch (e) {
    show(e.message);
    button.disabled = false;
  }
});
