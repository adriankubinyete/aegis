import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { Client, type Ctx, setup } from "./helpers";

let c: Ctx, owner: Client;
const OWNER = ["owner@example.com", "owner-password-123"] as const;
const f: Record<string, string> = {};
const page = async (returnTo?: string) =>
  (await new Client(c.app).req("GET", returnTo ? `/login?return_to=${encodeURIComponent(returnTo)}` : "/login")).body;

beforeAll(async () => {
  c = await setup();
  owner = await new Client(c.app).login(...OWNER);
  const app = await owner.req("POST", "/admin/apps", {
    json: { slug: "loginapp", name: "Demo <b>App</b>", redirectUris: ["http://localhost:4000/cb"] },
  });
  expect(app.statusCode, app.body).toBe(201);
  f.clientId = app.json().clientId;
});
afterAll(async () => {
  await c.app.close();
});

describe("sign-in page", () => {
  test("the login field takes an email or a username", async () => {
    const body = await page();
    expect(body).toContain("E-mail ou usuário");
    expect(body).toMatch(/<input id="email" name="email" type="text"/);
    expect(body).toContain('autocomplete="username"');
    expect(body).toContain('maxlength="254"');
  });

  test("the passkey is a shortcut above the password form, with its name when it is alone", async () => {
    const body = await page();
    expect(body.indexOf("data-passkey=")).toBeLessThan(body.indexOf('name="password"'));
    expect(body).toContain("</svg>Chave de acesso</button>");
    expect(body).toContain("/static/login.js"); // disables the submit button while it posts
  });

  test("a wrong password shows by the field, also without JS", async () => {
    const cl = new Client(c.app);
    await cl.pageCsrf();
    const r = await cl.req("POST", "/login", { form: { email: "nobody@login.test", password: "nope", _csrf: cl.csrf! } });
    expect(r.statusCode).toBe(401);
    expect(r.body).toMatch(/id="password"[^>]* aria-invalid="true"/);
    expect(r.body).toMatch(/<p class="msg bad" id="login-error"[^>]*data-login-error>Usuário ou senha incorretos\.<\/p>/);
    expect(await page()).toMatch(/data-login-error hidden><\/p>/);
  });

  test("says why the person is here; an unknown reason says nothing", async () => {
    const at = async (q: string) => (await new Client(c.app).req("GET", `/login?${q}`)).body;
    expect(await at("reason=out")).toContain("Você saiu da sua conta.");
    expect(await at("reason=expired&return_to=%2Fconsole%2Fusers")).toContain("Sua sessão expirou.");
    expect(await at("google=unknown")).toMatch(/class="note bad" role="alert">Não há uma conta ativa/);
    expect(await at("reason=%3Cb%3Ex")).not.toContain('class="note');
    expect(await page()).not.toContain('class="note');
  });

  test("the help and privacy links show only when they are set", async () => {
    expect(await page()).not.toContain('class="legal"');
    const s = await setup({ HELP_URL: "https://example.com/ajuda" });
    const { body } = await new Client(s.app).req("GET", "/login");
    await s.app.close();
    expect(body).toContain('<a href="https://example.com/ajuda">Ajuda</a>');
    expect(body).not.toContain("Privacidade");
  });

  test("names the app from return_to, escaped as text", async () => {
    const body = await page(`/authorize?response_type=code&client_id=${f.clientId}&scope=openid`);
    expect(body).toContain("<h1><small>Entre para continuar em</small> Demo &lt;b&gt;App&lt;/b&gt;</h1>");
    expect(body).toContain('<span class="app-icon" aria-hidden="true">D</span>'); // no icon: the first letter
    expect(body).toContain('<p class="by">Login pelo');
    expect(body).not.toContain("/static/hero.js");
    expect(body).not.toContain("<b>App</b>");
  });

  test("without a known client (Aegis itself) the page is the split one, with the Aegis half", async () => {
    for (const p of [await page(), await page("/authorize?client_id=app_unknown"), await page("/console/")]) {
      expect(p).toContain("<h1>Entre na sua conta</h1>");
      expect(p).toContain('<body class="split">');
      expect(p).toContain("/static/hero.js");
      expect(p).not.toContain("para continuar em");
    }
  });

  test("signing in with nowhere to go back to (after a sign-out) ends in the console", async () => {
    const r = await new Client(c.app).req("GET", "/");
    expect(r.statusCode).toBe(302);
    expect(r.headers.location).toBe("/console/");
  });

  test("root (not an email) signs in from the form", async () => {
    await c.services.users.create({ email: "root", name: "Root" }).then((u) => c.services.credentials.setPassword(u.id, "aegis"));
    const cl = new Client(c.app);
    await cl.pageCsrf();
    const r = await cl.req("POST", "/login", { form: { email: "root", password: "aegis", _csrf: cl.csrf!, return_to: "/x" } });
    expect(r.statusCode, r.body).toBe(303);
  });

  test("the page script asks for JSON: a redirect to follow, or an error code (never follows the redirect itself)", async () => {
    await c.services.users.create({ email: "json@login.test", name: "J" }).then((u) => c.services.credentials.setPassword(u.id, "pw-1234"));
    const cl = new Client(c.app);
    await cl.pageCsrf();
    const json = { accept: "application/json" };
    const bad = await cl.req("POST", "/login", { form: { email: "json@login.test", password: "nope", _csrf: cl.csrf! }, headers: json });
    expect(bad.statusCode).toBe(401);
    expect(bad.json().error.code).toBe("invalid_credentials");
    const ok = await cl.req("POST", "/login", {
      form: { email: "json@login.test", password: "pw-1234", _csrf: cl.csrf!, return_to: "/console/" },
      headers: json,
    });
    expect(ok.statusCode, ok.body).toBe(200);
    expect(ok.json()).toEqual({ redirect: "/console/" });
  });
});

describe("pages are in Portuguese", () => {
  test("html lang is pt-BR", async () => {
    expect(await page()).toContain('<html lang="pt-BR">');
  });
});

describe("API errors shown on pages", () => {
  test("known codes become Portuguese text; unknown ones fall back by status", async () => {
    const path = "../src/static/http.js"; // browser JS (no types); a .d.ts in static/ would be served publicly
    const { errorText } = (await import(path)) as { errorText: (status: number, error: unknown) => string };
    expect(errorText(400, { code: "recovery_failed", message: "The recovery code is not valid or was already used" })).toBe(
      "Código de recuperação inválido ou já usado.",
    );
    expect(errorText(429, { code: "fst_err_rate_limit" })).toBe("Muitas tentativas. Aguarde um minuto e tente de novo.");
    expect(errorText(500, null)).toBe("Não foi possível concluir (erro 500). Tente de novo.");
  });
});
