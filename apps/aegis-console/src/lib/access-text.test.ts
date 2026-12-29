import { expect, test } from "bun:test";
import { accessGiven, integratedLeft, removeAccessQuestion } from "./access-text";
import { splitQuestion } from "./confirm";

const base = { who: "João", app: "Typevox", groups: [] as string[] };
const effect = (o: Partial<Parameters<typeof removeAccessQuestion>[0]>) =>
  splitQuestion(removeAccessQuestion({ ...base, integrated: true, ...o })).description;

test("removing from an integrated app says that the app's own password still works", () => {
  expect(effect({})).toBe("João não entra mais em Typevox pelo Aegis, mas ainda pode entrar se tiver senha no próprio aplicativo.");
});
test("removing from a controlled app says that the roles go too", () => {
  expect(effect({ integrated: false })).toBe("João não entra mais em Typevox e perde os papéis e as exceções que tem nele.");
});
test("while a group opens the app, the person still enters", () => {
  expect(effect({ groups: ["Suporte"] })).toBe("João continua entrando pelo grupo Suporte.");
  expect(effect({ groups: ["Suporte", "Comercial"], integrated: false })).toBe(
    "João continua entrando pelos grupos Suporte e Comercial, e perde os papéis e as exceções individuais.",
  );
});
test("a suspended person is not told to be able to enter now", () => {
  expect(accessGiven({ ...base, integrated: true, suspended: true })).not.toContain("já pode");
});
test("the integrated apps of the organization are named, up to three", () => {
  expect(integratedLeft([])).toBe("");
  expect(integratedLeft(["A", "B"])).toStartWith(", mas em A e B ");
  expect(integratedLeft(["A", "B", "C", "D"])).toStartWith(", mas em A, B e mais 2 ");
});
