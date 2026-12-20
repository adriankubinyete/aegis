// Small parts shared by the access groups of Aegis and of the companies.
import { CheckIcon } from "lucide-react";
import type * as React from "react";
import { cn } from "@/lib/utils";

export const SmallTitle = ({ children }: { children: React.ReactNode }) => (
  <h3 className="text-[11px] font-medium tracking-wide text-muted-foreground uppercase">{children}</h3>
);

/** A toggle pill: on = highlighted with ✓; a pending change = dashed outline. */
export function Pill({
  on,
  changed,
  disabled,
  title,
  onClick,
  children,
}: {
  on: boolean;
  changed?: boolean;
  disabled?: boolean;
  title?: string;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      aria-pressed={on}
      disabled={disabled}
      title={title}
      onClick={onClick}
      className={cn(
        "inline-flex h-7 max-w-full items-center gap-1.5 rounded-full border px-3 text-[13px] transition-colors disabled:opacity-50",
        on
          ? "border-link/60 bg-link/12 text-link"
          : "border-border text-muted-foreground hover:border-muted-foreground hover:text-foreground",
        changed && "outline-2 outline-offset-1 outline-warn/70 outline-dashed",
      )}
    >
      {on && <CheckIcon className="size-3.5 shrink-0" />}
      <span className="truncate">{children}</span>
    </button>
  );
}

/** Two columns in one frame as tall as the screen: the list scrolls in its column, with its action at the bottom. */
export function ListFrame({ list, action, children }: { list: React.ReactNode; action?: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className="grid overflow-hidden rounded-[12px] border lg:h-[calc(100dvh-18rem)] lg:min-h-[26rem] lg:grid-cols-[17rem_minmax(0,1fr)]">
      <div className="flex min-h-0 min-w-0 flex-col border-b lg:border-r lg:border-b-0">
        <ul className="grid min-h-0 flex-1 content-start gap-0.5 overflow-y-auto p-3 max-lg:max-h-72">{list}</ul>
        {action && <div className="shrink-0 border-t p-3">{action}</div>}
      </div>
      <div className="min-h-0 min-w-0 overflow-y-auto">{children}</div>
    </div>
  );
}

export function ListRow({ on, onClick, children }: { on: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <li>
      <button
        type="button"
        aria-current={on}
        onClick={onClick}
        className={cn(
          "flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left transition-colors duration-100 hover:bg-surface-2",
          on && "bg-surface-2",
        )}
      >
        {children}
      </button>
    </li>
  );
}

/** the name of a row and the line under it */
export const RowText = ({ title, sub }: { title: string; sub: string }) => (
  <span className="min-w-0 flex-1">
    <span className="block truncate text-sm font-medium">{title}</span>
    <span className="block truncate text-xs text-muted-foreground">{sub}</span>
  </span>
);

export const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
/** the same limit as the API (common/schemas.ts, groupName) */
export const GROUP_NAME_MAX = 60;
