import { AlertTriangleIcon, TrashIcon } from "lucide-react";
import { type ReactNode, useState, useSyncExternalStore } from "react";
import { Button } from "@/components/ui/button";
import { AlertDialog, AlertDialogCancel, AlertDialogContent, DialogFooter } from "@/components/ui/dialog";
import { splitQuestion } from "@/lib/confirm";

/** `icon`: the action's own (a trash for deleting, a pause for suspending); a warning sign without it */
type Ask = { question: string; actionLabel?: string; danger?: boolean; icon?: ReactNode; resolve: (ok: boolean) => void };
let current: Ask | null = null;
const listeners = new Set<() => void>();
const emit = () => {
  for (const l of listeners) l();
};

/**
 * The console's confirmation, in place of the browser's `confirm()`: "Excluir X? Não dá para desfazer." becomes a dialog
 * titled by the question, with the rest as its text. Resolves true on the action, false on cancel or Esc.
 */
export function askConfirm(question: string, o: { actionLabel?: string; danger?: boolean; icon?: ReactNode } = {}): Promise<boolean> {
  current?.resolve(false);
  return new Promise((resolve) => {
    current = { question, ...o, resolve };
    emit();
  });
}

/** actions that take something away: a trash, unless the caller gives its own icon */
const REMOVES = /^(excluir|remover|apagar|descartar|revogar)/i;

/** Mounted once (App): shows the pending question. */
export function ConfirmHost() {
  const ask = useSyncExternalStore(
    (l) => (listeners.add(l), () => listeners.delete(l)),
    () => current,
  );
  const [busy, setBusy] = useState(false);
  if (!ask) return null;
  const { title, description, action, danger } = splitQuestion(ask.question);
  const isDanger = ask.danger ?? danger;
  const close = (ok: boolean) => {
    ask.resolve(ok);
    if (current === ask) current = null;
    setBusy(false);
    emit();
  };
  return (
    <AlertDialog open onOpenChange={(o) => !o && close(false)}>
      <AlertDialogContent
        title={title}
        description={description}
        icon={ask.icon ?? (REMOVES.test(ask.actionLabel ?? action) ? <TrashIcon /> : <AlertTriangleIcon />)}
        tone={isDanger ? "danger" : undefined}
        onCancel={() => close(false)}
      >
        <DialogFooter>
          <AlertDialogCancel asChild>
            <Button>Cancelar</Button>
          </AlertDialogCancel>
          <Button variant={isDanger ? "danger" : "default"} disabled={busy} autoFocus onClick={() => (setBusy(true), close(true))}>
            {ask.actionLabel ?? action}
          </Button>
        </DialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
