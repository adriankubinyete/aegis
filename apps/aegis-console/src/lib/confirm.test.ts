import { expect, test } from "bun:test";
import { splitQuestion } from "./confirm";

test("the question is the title, the rest its text, the first word the action", () => {
  expect(splitQuestion('Excluir o papel "x"? Não dá para desfazer.')).toEqual({
    title: 'Excluir o papel "x"?',
    description: "Não dá para desfazer.",
    action: "Excluir",
    danger: true,
  });
  expect(splitQuestion("Gerar um novo client secret? O atual para de funcionar.").danger).toBe(false);
  expect(splitQuestion("Sem pergunta").description).toBe("");
});
