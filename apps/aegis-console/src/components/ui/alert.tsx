import { CircleAlertIcon, TriangleAlertIcon } from "lucide-react";
import type * as React from "react";
import { cn } from "@/lib/utils";

export type AlertTone = "error" | "warning";
const TONE: Record<AlertTone, string> = {
  error: "border-danger-solid/45 bg-destructive-bg/70 [--solid-fg:#fff] [--solid:var(--danger-solid)]",
  warning: "border-warn/45 bg-warn-bg/70 [--solid-fg:var(--background)] [--solid:var(--warn)]",
};

/**
 * Banner in the danger zone's look: a tinted box, the icon in a solid square, the title in the text color with the
 * sentence muted under it, and `actions` on the right.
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
      className={cn("my-3 flex flex-wrap items-center gap-x-3.5 gap-y-2 rounded-xl border p-4 text-sm", TONE[tone], className)}
      {...p}
    >
      {/* the icon in a solid square, like the rows of the danger zone */}
      <span className="grid size-7 shrink-0 place-items-center self-start rounded-md bg-(--solid) text-(--solid-fg) [&_svg]:size-4">
        <Icon aria-hidden />
      </span>
      <div className="min-w-0 flex-1 basis-60">
        <p className="font-medium text-foreground">{title}</p>
        {children && <div className="text-muted-foreground">{children}</div>}
      </div>
      {actions && <div className="ml-auto flex shrink-0 items-center gap-1.5">{actions}</div>}
    </div>
  );
}
