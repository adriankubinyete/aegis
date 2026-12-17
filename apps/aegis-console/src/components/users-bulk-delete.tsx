import { useState } from "react";
import { Button } from "@/components/ui/button";
import { notify } from "@/components/ui/sonner";
import type { Selection } from "@/lib/selection";
import { client, unwrap } from "../api";
import { apiErrorText } from "../api-errors";
import type { useAct } from "../ui";
import { ConfirmDialog } from "./confirm-dialog";
import { SelectionBar } from "./selection-bar";

/** the API's limit for one call */
const MAX = 100;
type Refused = { email: string; why: string };

/** The selected accounts and the button that deletes them all. Some may be refused: each is listed with its reason. */
export function UsersBulkDelete({
  sel,
  emailOf,
  act,
  onDone,
}: {
  sel: Selection;
  emailOf: (id: string) => string;
  act: ReturnType<typeof useAct>;
  onDone: () => void;
}) {
  const [refused, setRefused] = useState<Refused[]>([]);
  const many = sel.count === 1 ? "1 usuário" : `${sel.count} usuários`;
  const remove = () =>
    act.run(async () => {
      const r = await unwrap(client.POST("/admin/users/delete", { body: { userIds: sel.ids } }));
      setRefused(r.refused.map((x) => ({ email: emailOf(x.id), why: apiErrorText(x) })));
      const n = r.deleted.length;
      if (n) notify("success", n === 1 ? "1 usuário excluído." : `${n} usuários excluídos.`);
      sel.clear();
      onDone();
    });
  return (
    <>
      {refused.length > 0 && (
        <div role="alert" className="mb-3 animate-enter rounded-lg border bg-warn-bg px-3 py-2.5 text-sm">
          <div className="flex items-center justify-between gap-3">
            <b className="font-semibold text-warn">
              {refused.length === 1 ? "1 conta não foi excluída" : `${refused.length} contas não foram excluídas`}
            </b>
            <Button size="sm" variant="ghost" onClick={() => setRefused([])}>
              Fechar
            </Button>
          </div>
          <ul className="mt-1 grid max-h-40 gap-1 overflow-y-auto">
            {refused.map((r) => (
              <li key={r.email}>
                <span className="font-medium">{r.email}</span>: {r.why}
              </li>
            ))}
          </ul>
        </div>
      )}
      <SelectionBar sel={sel} noun={["usuário", "usuários"]}>
        {sel.count > MAX ? (
          <span className="text-muted-foreground">Selecione no máximo {MAX} por vez.</span>
        ) : (
          <ConfirmDialog
            trigger={
              <Button size="sm" variant="danger" disabled={act.busy}>
                Excluir
              </Button>
            }
            title={`Excluir ${many}?`}
            description="As contas e todos os acessos delas são apagados, e as pessoas saem de tudo. A auditoria guarda o nome, o e-mail e o que cada uma fez. Não dá para desfazer."
            confirmWord="excluir"
            actionLabel={`Excluir ${many}`}
            onConfirm={remove}
          />
        )}
      </SelectionBar>
    </>
  );
}
