// "Excluir o papel X? Não dá para desfazer." -> title "Excluir o papel X?", text "Não dá para desfazer.", action "Excluir".
const DANGER = /^(excluir|remover|suspender|redefinir|desligar|tirar|descartar|revogar)\b/i;

export function splitQuestion(q: string) {
  const i = q.indexOf("?");
  const title = (i >= 0 ? q.slice(0, i + 1) : q).trim();
  const description = i >= 0 ? q.slice(i + 1).trim() : "";
  const first = title.split(/\s+/)[0]?.replace(/[?,.]$/, "") ?? "Confirmar";
  return { title, description, action: first || "Confirmar", danger: DANGER.test(title) };
}
