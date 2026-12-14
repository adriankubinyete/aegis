// /invite#<token>: the token lives in the URL fragment, which browsers never send to servers.
// It is moved to sessionStorage (and out of the address bar) so it survives the sign-in round trip.
import { post } from "./http.js";

const KEY = "aegis.invite";
const $ = (s) => document.querySelector(`[data-invite-${s}]`);
const root = document.querySelector("[data-invite]");
const csrf = root.dataset.csrf;

if (location.hash.length > 1) {
  sessionStorage.setItem(KEY, decodeURIComponent(location.hash.slice(1)));
  history.replaceState(null, "", location.pathname);
}
const token = sessionStorage.getItem(KEY);

const status = (text) => ($("status").textContent = text);
const fail = (msg) => {
  $("error").textContent = msg;
  $("error").hidden = false;
};
const done = (text) => {
  sessionStorage.removeItem(KEY);
  for (const s of ["new", "accept", "signin", "switch"]) $(s).hidden = true;
  $("title").textContent = "You're in";
  status(text);
};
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
  if (!token) return status("This link is incomplete. Open the invitation link again, exactly as you received it.");
  let p;
  try {
    p = await post("/invitations/preview", csrf, { token });
  } catch (e) {
    sessionStorage.removeItem(KEY);
    return status(e.message);
  }
  $("title").textContent = `Join ${p.orgName}`;
  const as = `${p.email} is invited to ${p.orgName} as ${p.orgRole.toLowerCase()}.`;

  if (!p.hasAccount) {
    status(`${as} Create your account.`);
    const form = $("new");
    form.hidden = false;
    form.addEventListener("submit", async (ev) => {
      ev.preventDefault();
      const f = new FormData(form);
      if (f.get("password") !== f.get("password2")) return fail("The passwords are different.");
      const ok = await accept({ name: String(f.get("name")).trim(), password: f.get("password") }, form.querySelector("button"));
      if (ok) done(`Account created for ${p.email}. Sign in from the application you were invited to.`);
    });
  } else if (p.signedInAs === p.email) {
    status(as);
    const b = $("accept");
    b.hidden = false;
    b.addEventListener("click", async () => {
      if (await accept({}, b)) done(`${p.email} is now a member of ${p.orgName}.`);
    });
  } else if (p.signedInAs) {
    status(`${as} This browser is signed in as ${p.signedInAs}. Sign out, then sign in as ${p.email}.`);
    const b = $("switch");
    b.hidden = false;
    b.addEventListener("click", async () => {
      b.disabled = true;
      await fetch("/admin/session", { method: "DELETE", credentials: "same-origin", headers: { "x-csrf-token": csrf } });
      location.assign("/login?return_to=%2Finvite");
    });
  } else {
    status(`${as} Sign in as ${p.email} to accept.`);
    $("signin").hidden = false;
  }
}
main();
