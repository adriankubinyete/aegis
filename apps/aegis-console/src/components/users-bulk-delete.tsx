import { Trash2Icon } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { notify } from "@/components/ui/sonner";
import type { Selection } from "@/lib/selection";
import { client, unwrap } from "../api";
import { apiErrorText } from "../api-errors";
import type { useAct } from "../ui";
import { ConfirmDialog } from "./confirm-dialog";
import { type Refused, RefusedList, SelectionBar } from "./selection-bar";

/** the API's limit for one call */
const MAX = 100;

/** The selected accounts and the button that deletes them all. Some may be refused: each is listed with its reason. */
const BATCH = 100;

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
      // the API takes 100 per request: a bigger selection ("Carregar mais", then "select all") goes in parts
      const r = { deleted: [] as string[], refused: [] as { id: string; code: string; message: string; status: number }[] };
      for (let i = 0; i < sel.ids.length; i += BATCH) {
        const part = await unwrap(client.POST("/admin/users/delete", { body: { userIds: sel.ids.slice(i, i + BATCH) } }));
        r.deleted.push(...part.deleted);
        r.refused.push(...part.refused);
      }
      setRefused(r.refused.map((x) => ({ name: emailOf(x.id), why: apiErrorText(x) })));
      const n = r.deleted.length;
      if (n) notify("success", n === 1 ? "1 usuário excluído." : `${n} usuários excluídos.`);
      sel.clear();
      onDone();
    });
  return (
    <>
      <RefusedList
        refused={refused}
        title={refused.length === 1 ? "1 conta não foi excluída" : `${refused.length} contas não foram excluídas`}
        onClose={() => setRefused([])}
      />
      <SelectionBar sel={sel} noun={["usuário", "usuários"]}>
        {sel.count > MAX ? (
          <span className="px-1 text-muted-foreground">Selecione no máximo {MAX} por vez.</span>
        ) : (
          <ConfirmDialog
            trigger={
              <Button size="sm" variant="destructive" disabled={act.busy}>
                <Trash2Icon />
                Excluir
              </Button>
            }
            title={`Excluir ${many}?`}
            description="As contas e todos os acessos são apagados. Não dá para desfazer."
            confirmWord="excluir"
            actionLabel={`Excluir ${many}`}
            onConfirm={remove}
          />
        )}
      </SelectionBar>
    </>
  );
}
