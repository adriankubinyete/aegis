import { CheckIcon, ChevronRightIcon, CopyIcon } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import { Button, IconButton } from "@/components/ui/button";
import { notify } from "@/components/ui/sonner";
import { cn } from "@/lib/utils";

/** Copies, confirms with a toast, and says "copied" for 1.5 s (a check that pops in place of the copy icon). */
function useCopy(value: string, done: string) {
  const [copied, setCopied] = useState(false);
  const t = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(t.current), []);
  const copy = () =>
    navigator.clipboard.writeText(value).then(
      () => {
        notify("success", done);
        setCopied(true);
        clearTimeout(t.current);
        t.current = setTimeout(() => setCopied(false), 1500);
      },
      () => notify("warning", "Não foi possível copiar.", { description: "Selecione o texto e copie com Ctrl C." }),
    );
  return { copied, copy };
}

/** The copy icon, or the check that pops while "copied" (keyed so the pop runs again on every copy). */
const CopyGlyph = ({ copied, className }: { copied: boolean; className?: string }) =>
  copied ? <CheckIcon key="ok" className={cn("animate-pop text-ok", className)} /> : <CopyIcon key="copy" className={className} />;

/** Copies `value` and confirms with a toast (`done`), or warns when the browser refuses. */
export function CopyButton({ value, done = "Copiado.", label = "Copiar" }: { value: string; done?: string; label?: string }) {
  const { copied, copy } = useCopy(value, done);
  return (
    <IconButton label={copied ? "Copiado" : label} onClick={copy}>
      <CopyGlyph copied={copied} />
    </IconButton>
  );
}

/** A value that copies itself: the whole field (text and icon) is one button. */
export function CopyField({
  value,
  done = "Copiado.",
  label = "Copiar",
  className,
  wrap,
}: {
  value: string;
  done?: string;
  label?: string;
  className?: string;
  /** breaks a long value over lines instead of cutting it */
  wrap?: boolean;
}) {
  const { copied, copy } = useCopy(value, done);
  return (
    <button
      type="button"
      aria-label={copied ? "Copiado" : label}
      title={label}
      onClick={copy}
      className={cn(
        "group -mx-1.5 flex max-w-full min-w-0 items-center gap-2 rounded-md px-1.5 py-0.5 text-left transition-colors duration-100 hover:bg-surface-2 focus-visible:outline-2 focus-visible:outline-ring",
        className,
      )}
    >
      <code className={cn("font-mono text-xs", wrap ? "break-all" : "truncate")}>{value}</code>
      <CopyGlyph copied={copied} className={cn("size-3.5 shrink-0", !copied && "text-muted-foreground group-hover:text-foreground")} />
    </button>
  );
}

/** A value to copy as a chip, beside other chips (a request id by its status). */
export const CopyChip = (p: { value: string; done: string; label: string }) => (
  <CopyField {...p} className="mx-0 bg-foreground/6 px-2.5 py-1.5 hover:bg-foreground/11" />
);

/** A block of code (JSON, a stack) with its title and "Copiar"; the text goes as text, never as HTML. */
export function CodeBlock({
  title,
  code,
  done,
  danger,
  fold,
}: {
  title: string;
  code: string;
  done: string;
  danger?: boolean;
  /** its title opens and closes it; the value is how it starts. Without it, always open */
  fold?: "open" | "closed";
}) {
  const [open, setOpen] = useState(fold !== "closed");
  const id = useId();
  const { copied, copy } = useCopy(code, done);
  return (
    <section aria-label={title} className={cn("overflow-hidden rounded-lg border", danger && "border-danger-solid/40")}>
      <div
        className={cn(
          "flex items-center justify-between px-3 py-2 text-xs",
          danger ? "bg-destructive-bg text-destructive" : "bg-surface-2 text-muted-foreground",
        )}
      >
        {fold ? (
          <button
            type="button"
            aria-expanded={open}
            aria-controls={id}
            onClick={() => setOpen(!open)}
            className="-my-2 -ml-3 flex flex-1 items-center gap-1.5 py-2 pl-3 text-left hover:text-foreground focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring"
          >
            <ChevronRightIcon className={cn("size-3.5 transition-transform duration-200", open && "rotate-90")} aria-hidden />
            {title}
          </button>
        ) : (
          title
        )}
        <Button size="sm" variant="ghost" className="-my-1 h-7" onClick={copy}>
          <CopyGlyph copied={copied} />
          Copiar
        </Button>
      </div>
      {/* the row goes from 0fr to 1fr, so the height animates without being measured; closed, it is out of the keyboard's reach */}
      <div
        id={id}
        className={cn(
          "grid transition-[grid-template-rows,visibility] duration-200 ease-out",
          open ? "grid-rows-[1fr]" : "invisible grid-rows-[0fr]",
        )}
      >
        {/* whole: the dialog or the drawer around it scrolls; a line breaks between words, inside one only when it must */}
        <div className="min-h-0 overflow-hidden">
          <pre className="bg-background/60 px-3 py-2.5 font-mono text-xs leading-5 wrap-anywhere whitespace-pre-wrap text-foreground/85">
            {code}
          </pre>
        </div>
      </div>
    </section>
  );
}
