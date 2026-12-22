import { expect, test } from "bun:test";
import { fileURLToPath } from "node:url";
import { Glob } from "bun";
import { apiErrorText, BY_MESSAGE, browserErrorText, noResponse } from "./api-errors";

test("a known API message becomes its Portuguese text", () => {
  expect(apiErrorText({ code: "conflict", message: "Organization slug already exists", status: 409 })).toBe(
    "Já existe uma organização com esse slug.",
  );
});

test("notFound messages are translated by the resource name", () => {
  expect(apiErrorText({ code: "not_found", message: "Organization not found", status: 404 })).toBe("Organização não encontrada.");
});

test("an unknown message falls back to the code, then to the status", () => {
  expect(apiErrorText({ code: "forbidden", message: "Forbidden", status: 403 })).toBe("Você não tem permissão para isso.");
  expect(apiErrorText({ code: "conflict", message: "Something new", status: 409 })).toBe(
    "Não foi possível concluir: há um conflito com o estado atual.",
  );
  expect(apiErrorText({ code: "weird", message: "x", status: 500 })).toBe("Erro no servidor (500). Tente de novo em instantes.");
  expect(apiErrorText({ code: "weird", message: "x", status: 418 })).toBe("Não foi possível concluir (erro 418).");
  expect(apiErrorText({ code: "client_error", message: "Failed to fetch", status: 0 })).toBe(
    "Sem conexão com o servidor. Confira sua rede e tente de novo.",
  );
});

// The API answers in English; this map translates its exact messages. A message renamed in the IdP must be renamed here too.
test("every mapped message still exists in the IdP source", async () => {
  let src = "";
  const dir = fileURLToPath(new URL("../../aegis-idp/src", import.meta.url));
  for await (const f of new Glob("**/*.ts").scan(dir)) if (!f.includes("generated")) src += await Bun.file(`${dir}/${f}`).text();
  const missing = Object.keys(BY_MESSAGE).filter((m) => !src.includes(`"${m}"`) && !src.includes(`("${m.replace(/ not found$/, "")}"`));
  expect(missing).toEqual([]);
});

test("errors raised in the browser keep their own text, except network failures and WebAuthn errors", () => {
  expect(apiErrorText({ code: "client_error", message: "Nenhuma chave de acesso foi criada", status: 0 })).toBe(
    "Nenhuma chave de acesso foi criada",
  );
  for (const m of ["Failed to fetch", "Load failed", "NetworkError when attempting to fetch resource."])
    expect(apiErrorText({ code: "client_error", message: m, status: 0 })).toBe(
      "Sem conexão com o servidor. Confira sua rede e tente de novo.",
    );
  expect(browserErrorText(new DOMException("The operation either timed out or was not allowed.", "NotAllowedError"))).toBe(
    "A chave de acesso foi cancelada, o tempo acabou ou outro pedido já estava aberto.",
  );
});

test("no response: a 5xx with no API code, or a network failure", () => {
  expect(noResponse({ code: "unknown", message: "HTTP 502", status: 502 })).toBe(true);
  expect(noResponse({ code: "client_error", message: "Failed to fetch", status: 0 })).toBe(true);
  expect(noResponse({ code: "internal_error", message: "Internal", status: 500 })).toBe(false); // the API answered
  expect(noResponse({ code: "unknown", message: "HTTP 404", status: 404 })).toBe(false);
  expect(noResponse({ code: "client_error", message: "Escolha um arquivo.", status: 0 })).toBe(false);
});
