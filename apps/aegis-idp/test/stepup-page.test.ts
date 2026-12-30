import { afterAll, beforeAll, expect, test } from "bun:test";
import { Secret, TOTP } from "otpauth";
import { Client, type Ctx, newAuthenticator, setup } from "./helpers";

// What /login/stepup shows for each set of factors.
let c: Ctx;
const PW = "correct-horse-battery-1";
const TO = "/authorize?client_id=app_x&state=a b";

const session = async (email: string) => {
  const cl = new Client(c.app);
  await cl.pageCsrf();
  expect((await cl.req("POST", "/login", { form: { email, password: PW, _csrf: cl.csrf } })).statusCode).toBe(303);
  cl.csrf = (await cl.req("GET", "/admin/session")).json().csrfToken;
  return cl;
};
/** a person with these factors, and the page as their next password sign-in shows it */
const page = async (email: string, has: { passkey?: boolean; app?: boolean; codes?: boolean }) => {
  const u = await c.services.users.create({ email, name: "P" });
  await c.services.credentials.setPassword(u.id, PW);
  const cl = await session(email);
  if (has.app) {
    const { secret } = (await cl.req("POST", "/me/totp/setup")).json();
    const r = await cl.req("POST", "/auth/stepup/totp", { json: { code: new TOTP({ secret: Secret.fromBase32(secret) }).generate() } });
    cl.csrf = r.json().csrfToken;
  }
  if (has.passkey) await cl.stepUp(newAuthenticator());
  if (has.codes) expect((await cl.req("POST", "/me/recovery-codes")).statusCode).toBe(200);
  const r = await (await session(email)).req("GET", `/login/stepup?return_to=${encodeURIComponent(TO)}`);
  expect(r.statusCode).toBe(200);
  return r.body;
};
const view = (body: string, name: string) => body.split('data-view="').find((v) => v.startsWith(`${name}"`)) ?? "";

beforeAll(async () => {
  c = await setup();
});
afterAll(() => c.app.close());

test("every way: two cards, the recovery code as a link, and the account at the bottom", async () => {
  const b = await page("all@step.test", { passkey: true, app: true, codes: true });
  const choice = view(b, "factors");
  expect(choice).toContain("Confirme sua identidade");
  expect(choice.match(/class="card-row"/g)).toHaveLength(2);
  expect(choice.match(/data-show-view="recovery"/g)).toHaveLength(1);
  expect(view(b, "totp")).toStartWith('totp" hidden');
  expect(view(b, "totp")).toContain('data-show-view="factors"');
  expect(b).toContain("Conectado como all@step.test");
  expect(b).toContain(`href="/login?return_to=${encodeURIComponent(TO)}">Trocar de conta`);
  expect(b).not.toContain("Entrar com outra conta");
});

test("the app and recovery codes only: the code is asked at once, and the recovery code leads back to it", async () => {
  const b = await page("app@step.test", { app: true, codes: true });
  expect(view(b, "factors")).toBe("");
  expect(view(b, "totp")).not.toStartWith('totp" hidden');
  expect(view(b, "totp")).toContain('data-show-view="recovery"');
  expect(view(b, "recovery")).toContain('data-show-view="totp"');
  expect(view(b, "recovery")).toContain('maxlength="64"');
});

test("the app alone: nothing else to choose", async () => {
  const b = await page("only@step.test", { app: true });
  expect(b).toContain("data-totp-form");
  expect(b).not.toContain("data-show-view");
});
