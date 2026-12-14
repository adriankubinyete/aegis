// /login/recovery-codes: generates the codes once on load and shows them (CSP forbids inline scripts).
import { post } from "./http.js";

const list = document.querySelector("[data-recovery-codes]");
const copy = document.querySelector("[data-recovery-copy]");
const errorBox = document.querySelector("[data-recovery-error]");
try {
  const { codes } = await post("/me/recovery-codes", list.dataset.csrf);
  for (const c of codes) list.append(Object.assign(document.createElement("li"), { textContent: c }));
  copy.hidden = false;
  copy.addEventListener("click", async () => {
    await navigator.clipboard.writeText(codes.join("\n"));
    copy.textContent = "Copied";
  });
} catch (e) {
  errorBox.textContent = e.message;
  errorBox.hidden = false;
}
