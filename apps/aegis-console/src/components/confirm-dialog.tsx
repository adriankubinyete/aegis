import { TrashIcon } from "lucide-react";
import { type ReactNode, useId, useState } from "react";
import { CopyField } from "@/components/copy-button";
import { Button } from "@/components/ui/button";
import { AlertDialog, AlertDialogCancel, AlertDialogContent, AlertDialogTrigger, DialogBody, DialogFooter } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

/**
 * Destructive confirmation. With `confirmWord`, the action stays disabled until the person types it
 * (e.g. the slug of what is deleted). The action button is disabled while `onConfirm` runs.
 */
export function ConfirmDialog({
  trigger,
  title,
  description,
  confirmWord,
  actionLabel,
  onConfirm,
  icon,
  open: openProp,
  onOpenChange,
}: {
  /** the button that opens it; leave it out and pass `open`/`onOpenChange` to open it from elsewhere (a menu) */
  trigger?: ReactNode;
  title: string;
  description: ReactNode;
  confirmWord?: string;
  actionLabel: string;
  onConfirm: () => Promise<unknown>;
  /** the dialog's icon (default: a trash can) */
  icon?: ReactNode;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
}) {
  const id = useId();
  const [own, setOwn] = useState(false);
  const open = openProp ?? own;
  const setOpen = (o: boolean) => (openProp === undefined ? setOwn(o) : onOpenChange?.(o));
  const [typed, setTyped] = useState("");
  const [busy, setBusy] = useState(false);
  const ok = !confirmWord || typed === confirmWord;
  const change = (o: boolean) => (setOpen(o), setTyped(""));
  const go = async () => {
    setBusy(true);
    try {
      await onConfirm();
      change(false);
    } finally {
      setBusy(false);
    }
  };
  return (
    <AlertDialog open={open} onOpenChange={change}>
      {trigger && <AlertDialogTrigger asChild>{trigger}</AlertDialogTrigger>}
      <AlertDialogContent title={title} description={description} icon={icon ?? <TrashIcon />} tone="danger" onCancel={() => change(false)}>
        <form
          className="contents"
          onSubmit={(e) => {
            e.preventDefault();
            if (ok && !busy) void go();
          }}
        >
          {confirmWord && (
            <DialogBody>
              {/* the word is a button that copies itself, so nobody has to type an e-mail by hand */}
              <div className="flex flex-wrap items-center gap-x-1.5 text-sm">
                <Label htmlFor={id} className="text-foreground">
                  Digite
                </Label>
                <CopyField value={confirmWord} label={`Copiar ${confirmWord}`} className="mx-0 font-semibold text-foreground" />
                <span>para confirmar</span>
              </div>
              <Input
                id={id}
                aria-label={`Digite ${confirmWord} para confirmar`}
                maxLength={confirmWord.length + 10}
                autoComplete="off"
                spellCheck={false}
                value={typed}
                onChange={(e) => setTyped(e.target.value)}
              />
            </DialogBody>
          )}
          <DialogFooter>
            <AlertDialogCancel asChild>
              <Button>Cancelar</Button>
            </AlertDialogCancel>
            <Button type="submit" variant="danger" disabled={!ok || busy}>
              {actionLabel}
            </Button>
          </DialogFooter>
        </form>
      </AlertDialogContent>
    </AlertDialog>
  );
}
