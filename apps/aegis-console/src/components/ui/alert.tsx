import { CircleAlertIcon, TriangleAlertIcon } from "lucide-react";
import type * as React from "react";
import { cn } from "@/lib/utils";

export type AlertTone = "error" | "warning";
const TONE: Record<AlertTone, string> = {
  error: "border-destructive/45 [--tone:var(--destructive)]",
  warning: "border-warn/45 [--tone:var(--warn)]",
};

/**
 * Banner as a card (shadcn destructive): border, icon and title carry the tone, the sentence under it keeps the
 * muted text color, and `actions` (the console's own outline buttons) at the top right.
 */
export function Alert({
  tone = "error",
  title,
  children,
  actions,
  className,
  ...p
}: Omit<React.ComponentProps<"div">, "title"> & { tone?: AlertTone; title: React.ReactNode; actions?: React.ReactNode }) {
  const Icon = tone === "warning" ? TriangleAlertIcon : CircleAlertIcon;
  return (
    <div
      role="alert"
      data-slot="alert"
      data-tone={tone}
      className={cn("my-3 flex flex-wrap items-start gap-x-3 gap-y-2 rounded-lg border bg-card px-4 py-3 text-sm", TONE[tone], className)}
      {...p}
    >
      <Icon aria-hidden className="mt-0.5 size-4 shrink-0 text-(--tone)" />
      <div className="min-w-0 flex-1 basis-60">
        <p className="font-medium text-(--tone)">{title}</p>
        {children && <div className="text-muted-foreground">{children}</div>}
      </div>
      {actions && <div className="ml-auto flex shrink-0 items-center gap-1.5">{actions}</div>}
    </div>
  );
}
