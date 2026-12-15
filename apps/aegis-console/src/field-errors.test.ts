import { expect, test } from "bun:test";
import { fieldErrors } from "./field-errors";

const URI = "must be an absolute http or https URI without fragment";

test("errors go to the field named by the first path segment, in Portuguese, with the list item", () => {
  const { byField, rest } = fieldErrors([
    { path: "/redirectUris/0", message: URI },
    { path: "/postLogoutRedirectUris/1", message: URI },
    { path: "/slug", message: "must match ^[a-z][a-z0-9_-]*$" },
  ]);
  expect(byField.get("redirectUris")).toBe("Item 1: use uma URI completa, com http:// ou https://, sem #fragmento.");
  expect(byField.get("postLogoutRedirectUris")).toBe("Item 2: use uma URI completa, com http:// ou https://, sem #fragmento.");
  expect(byField.get("slug")).toBe("Use só letras minúsculas, números, - e _, começando por uma letra.");
  expect(rest).toEqual([]);
});

test("two errors on the same field are joined", () => {
  const { byField } = fieldErrors([
    { path: "/redirectUris/0", message: URI },
    { path: "/redirectUris/2", message: URI },
  ]);
  expect(byField.get("redirectUris")).toContain("Item 1:");
  expect(byField.get("redirectUris")).toContain("Item 3:");
});

test("zod's default messages are translated; unknown ones become a generic text", () => {
  const { byField } = fieldErrors([
    { path: "/name", message: "Too small: expected string to have >=1 characters" },
    { path: "/email", message: "Invalid email address" },
    { path: "/x", message: "Something new from the API" },
  ]);
  expect(byField.get("name")).toBe("Muito curto.");
  expect(byField.get("email")).toBe("E-mail inválido.");
  expect(byField.get("x")).toBe("Valor inválido.");
});

test("an error without a path stays in the banner list", () => {
  expect(fieldErrors([{ path: "", message: "Invalid email address" }]).rest).toEqual(["E-mail inválido."]);
  expect(fieldErrors(undefined)).toEqual({ byField: new Map(), rest: [] });
});

// The IdP answers in English; a message renamed there must be renamed in EXACT too (or it falls back to "Valor inválido.").
test("every exact validation message still exists in the IdP source", async () => {
  const { EXACT } = await import("./field-errors");
  const { Glob } = await import("bun");
  const { fileURLToPath } = await import("node:url");
  const dir = fileURLToPath(new URL("../../aegis-idp/src", import.meta.url));
  let src = "";
  for await (const f of new Glob("**/*.ts").scan(dir)) if (!f.includes("generated")) src += await Bun.file(`${dir}/${f}`).text();
  expect(Object.keys(EXACT).filter((m) => !src.includes(`"${m}"`))).toEqual([]);
});
