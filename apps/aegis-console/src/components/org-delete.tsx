import type * as React from "react";
import { notify } from "@/components/ui/sonner";
import { client, unwrap } from "../api";
import { ConfirmDialog } from "./confirm-dialog";

/**
 * Delete an organization: the person types its slug to confirm. Members, invitations and app access go with it; the
 * people keep their accounts. Opened by a button (\`trigger\`) or from a menu (\`open\`/\`onOpenChange\`).
 */
export function OrgDeleteDialog({
  org,
  trigger,
  open,
  onOpenChange,
  onDone,
}: {
  org: { id: string; slug: string; name: string };
  trigger?: React.ReactNode;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  onDone: () => void;
}) {
  return (
    <ConfirmDialog
      trigger={trigger}
      open={open}
      onOpenChange={onOpenChange}
      title={`Excluir ${org.name}?`}
      description="Membros, convites e acessos são apagados. As contas das pessoas continuam. Não dá para desfazer."
      confirmWord={org.slug}
      actionLabel="Excluir organização"
      onConfirm={async () => {
        await unwrap(client.DELETE("/admin/orgs/{id}", { params: { path: { id: org.id } } }));
        notify("success", `${org.name} excluída.`);
        onDone();
      }}
    />
  );
}
