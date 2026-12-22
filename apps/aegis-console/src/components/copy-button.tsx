import { CheckIcon, CopyIcon } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { IconButton } from "@/components/ui/button";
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
