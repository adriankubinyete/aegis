import { CircleAlertIcon, TriangleAlertIcon, XIcon } from "lucide-react";
import type * as React from "react";
import { cn } from "@/lib/utils";
import { IconButton } from "./button";

export type AlertTone = "error" | "warning";
const LOOK: Record<AlertTone, string> = {
  error: "border-destructive/40 bg-destructive-bg text-destructive [--tone:var(--destructive)]",
  warning: "border-warn/40 bg-warn-bg text-warn [--tone:var(--warn)]",
};

/**
 * Banner: icon, title, an action sentence, then free content (buttons take the banner color; see
 * `alertButtonClass`). The ✕ is in the banner color. Text stays in the text color for legibility.
 */
export function Alert({
  tone = "error",
  title,
  children,
  onClose,
  className,
  ...p
}: Omit<React.ComponentProps<"div">, "title"> & { tone?: AlertTone; title: React.ReactNode; onClose?: () => void }) {
  const Icon = tone === "warning" ? TriangleAlertIcon : CircleAlertIcon;
  return (
    <div
      role="alert"
      data-slot="alert"
      data-tone={tone}
      className={cn("my-3 flex gap-3 rounded-[10px] border px-3.5 py-3.25", LOOK[tone], className)}
      {...p}
    >
      <Icon className="mt-px size-4.5 shrink-0" />
      <div className="min-w-0 flex-1">
        <b className="block font-semibold">{title}</b>
        <div className="text-foreground/90">{children}</div>
      </div>
      {onClose && (
        <IconButton
          label="Fechar"
          className="self-start text-(--tone) opacity-75 hover:bg-(--tone)/15 hover:text-(--tone) hover:opacity-100"
          onClick={onClose}
        >
          <XIcon />
        </IconButton>
      )}
    </div>
  );
}

/** A button inside a banner: outline in the banner color. Use with <Button variant="outline">. */
export const alertButtonClass = "border-(--tone)/45 bg-transparent text-(--tone) hover:bg-(--tone)/15 hover:text-(--tone)";

/** "Detalhes técnicos": collapsed by default, own arrow, no background on hover. */
export function AlertDetails({ children }: { children: React.ReactNode }) {
  return (
    <details className="group mt-2 text-[12.5px] text-muted-foreground">
      <summary className="inline-flex w-max cursor-pointer list-none items-center gap-1.5 py-0.5 font-medium hover:text-foreground [&::-webkit-details-marker]:hidden">
        <span
          aria-hidden
          className="size-1.5 -rotate-45 border-r-[1.5px] border-b-[1.5px] border-current transition-transform group-open:rotate-45"
        />
        Detalhes técnicos
      </summary>
      <dl className="mt-2 grid grid-cols-[auto_1fr_auto] items-start gap-x-3 gap-y-1 rounded-lg bg-background/55 px-2.5 py-2 leading-5 [&_dd:has(>button)]:-my-1">
        {children}
      </dl>
    </details>
  );
}
