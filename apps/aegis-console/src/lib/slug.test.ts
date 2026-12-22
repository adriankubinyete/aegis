import { expect, test } from "bun:test";
import { toSlug } from "../pages/Apps";

test("o slug sai do nome", () => {
  expect(toSlug("Painel de Vendas")).toBe("painel-de-vendas");
  expect(toSlug("  Ação & Gestão 2  ")).toBe("acao-gestao-2");
  expect(toSlug("123 Upload")).toBe("upload");
  expect(toSlug("a".repeat(70)).length).toBe(64);
});
