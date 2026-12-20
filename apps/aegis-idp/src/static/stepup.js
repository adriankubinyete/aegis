// /login/stepup: authenticator app (TOTP) enrollment and codes, and recovery codes. Passkeys are in passkey.js.
import { post } from "./http.js";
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
    setup.hidden = true;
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
  form?.addEventListener("submit", async (ev) => {
    ev.preventDefault();
    const button = form.querySelector('button[type="submit"]');
    button.disabled = true;
    const id = toast("loading", "Verificando o código...");
    try {
      const r = await post(url, form.dataset.csrf, { code: form.code.value, return_to: form.dataset.return });
      toast("success", "Confirmado.", { id });
      if (!("add" in form.dataset)) flashSignedIn(method); // adding one is not signing in
      location.assign(r.redirect);
    } catch (e) {
      toast("error", e.message, { id });
      button.disabled = false;
    }
  });
}
// a second form in the same card (recovery code): swap the views, the flow stays on this page
for (const link of document.querySelectorAll("[data-show-view]")) {
  link.addEventListener("click", () => {
    show("");
    for (const v of document.querySelectorAll("[data-view]")) v.hidden = v.dataset.view !== link.dataset.showView;
    const view = `[data-view="${link.dataset.showView}"]`;
    document.querySelector(`${view} input:not([type=hidden]), ${view} button`)?.focus();
  });
}

// recovery code in 3 slots of 4: typing moves on, Backspace on an empty slot goes back, pasting fills all three;
// the hidden "code" field carries "XXXX-XXXX-XXXX" (the server also reads O as 0 and I/L as 1)
const slots = [...document.querySelectorAll("[data-slots] input")];
const clean = (v) => v.toUpperCase().replace(/[^0-9A-Z]/g, "");
const fill = (from, text) => {
  let rest = clean(text);
  for (let i = from; i < slots.length && rest; i++) {
    slots[i].value = rest.slice(0, 4);
    rest = rest.slice(4);
  }
  const next = slots.find((s) => s.value.length < 4) ?? slots.at(-1);
  next?.focus();
};
slots.forEach((s, i) => {
  s.addEventListener("input", () => {
    const v = clean(s.value);
    if (v.length > 4) return fill(i, v); // typed or autofilled more than fits
    s.value = v;
    if (v.length === 4) slots[i + 1]?.focus();
  });
  s.addEventListener("keydown", (e) => {
    if (e.key === "Backspace" && s.value === "" && i > 0) {
      e.preventDefault();
      slots[i - 1].focus();
      slots[i - 1].value = slots[i - 1].value.slice(0, -1);
    }
  });
  s.addEventListener("paste", (e) => {
    e.preventDefault();
    fill(i, e.clipboardData.getData("text"));
  });
});
const rform = document.querySelector("[data-recovery-form]");
rform?.addEventListener(
  "submit",
  () => {
    rform.code.value = slots.map((s) => s.value).join("-");
  },
  true,
); // capture: runs before codeForm reads form.code

codeForm("[data-totp-form]", "/auth/stepup/totp", "totp");
codeForm("[data-recovery-form]", "/auth/stepup/recovery", "recovery");
