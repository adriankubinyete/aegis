// /forgot: asks for a password link. The answer is the same whether the account exists or not, and so is the text here.
import { post } from "./http.js";

const form = document.querySelector("[data-forgot]");
const error = document.querySelector("[data-forgot-error]");

form.addEventListener("submit", async (e) => {
  e.preventDefault();
  const button = form.querySelector("button");
  const email = String(new FormData(form).get("email")).trim();
  button.disabled = true;
  error.hidden = true;
  try {
    await post("/password/forgot", form.dataset.csrf, { email, ...(form.dataset.app ? { app: form.dataset.app } : {}) });
    form.hidden = true;
    document.querySelector("[data-forgot-status]").textContent =
      `Se ${email} tiver uma conta, o link chega em instantes e vale por 1 hora. Confira também a caixa de spam.`;
  } catch (err) {
    error.textContent = err.message;
    error.hidden = false;
  } finally {
    button.disabled = false;
  }
});
