import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { Client, type Ctx, setup } from "./helpers";

let c: Ctx, owner: Client;
const OWNER = ["owner@falevox.com.br", "owner-password-123"] as const;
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

  test("password comes first, the passkey is the alternative below it", async () => {
    const body = await page();
    expect(body.indexOf('name="password"')).toBeLessThan(body.indexOf("data-passkey="));
    expect(body).toContain("/static/login.js"); // disables the submit button while it posts
  });

  test("names the app from return_to, escaped as text", async () => {
    const body = await page(`/authorize?response_type=code&client_id=${f.clientId}&scope=openid`);
    expect(body).toContain("para continuar em Demo &lt;b&gt;App&lt;/b&gt;");
    expect(body).not.toContain("<b>App</b>");
  });

  test("falls back to Aegis without a known client", async () => {
    expect(await page()).toContain("para continuar em Aegis");
    expect(await page("/authorize?client_id=app_unknown")).toContain("para continuar em Aegis");
    expect(await page("/console/")).toContain("para continuar em Aegis");
  });

  test("root (not an email) signs in from the form", async () => {
    await c.services.users.create({ email: "root", name: "Root" }).then((u) => c.services.credentials.setPassword(u.id, "aegis"));
    const cl = new Client(c.app);
    await cl.pageCsrf();
    const r = await cl.req("POST", "/login", { form: { email: "root", password: "aegis", _csrf: cl.csrf!, return_to: "/x" } });
    expect(r.statusCode, r.body).toBe(303);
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
