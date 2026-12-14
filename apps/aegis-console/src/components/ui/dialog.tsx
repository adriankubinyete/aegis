import * as D from "@radix-ui/react-dialog";
import { cn } from "@/lib/utils";

export const Dialog = D.Root;
export const DialogTrigger = D.Trigger;
export const DialogClose = D.Close;

export function DialogContent({ title, className, children, ...p }: React.ComponentProps<typeof D.Content> & { title: string }) {
  return (
    <D.Portal>
      <D.Overlay className="fixed inset-0 bg-black/30" />
      <D.Content
        aria-describedby={undefined}
        className={cn(
          "fixed top-1/2 left-1/2 max-h-[90vh] w-[calc(100%-2rem)] max-w-lg -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-lg border bg-background p-5",
          className,
        )}
        {...p}
      >
        <D.Title className="mb-3 text-base font-semibold">{title}</D.Title>
        {children}
      </D.Content>
    </D.Portal>
  );
}
