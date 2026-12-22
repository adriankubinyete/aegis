import type * as React from "react";
import { notify } from "@/components/ui/sonner";
import { client, unwrap } from "../api";
import type { useAct } from "../ui";
import { ConfirmDialog } from "./confirm-dialog";

/** Delete an account: the person types its email to confirm. Opened from a menu (`open`/`onOpenChange`). */
export function UserDeleteDialog({
  user,
  open,
  onOpenChange,
  act,
  onDone,
}: {
  user: { id: string; email: string; name: string };
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** the page's action state: it shows why a deletion was refused */
  act: ReturnType<typeof useAct>;
  onDone: () => void;
}): React.ReactNode {
  return (
    <ConfirmDialog
      open={open}
      onOpenChange={onOpenChange}
      title={`Excluir ${user.name || user.email}?`}
      description="A conta e todos os acessos são apagados. Não dá para desfazer."
      confirmWord={user.email}
      actionLabel="Excluir usuário"
      onConfirm={() =>
        act.run(
          () => unwrap(client.DELETE("/admin/users/{id}", { params: { path: { id: user.id } } })),
          () => (notify("success", `${user.email} excluído.`), onDone()),
        )
      }
    />
  );
}
