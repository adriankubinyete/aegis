// Dashboard pieces shared by the overview pages: a number with an icon (a link when it leads to a list), and a card
// with a title row.
import { ArrowRightIcon } from "lucide-react";
import type * as React from "react";
import { Skeleton } from "@/components/ui/skeleton";

export function Stat({
  icon,
  label,
  value,
  to,
}: {
  icon: React.ReactNode;
  label: string;
  value: number | string | undefined;
  to?: string;
}) {
  const body = (
    <>
      <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-foreground/9 text-muted-foreground [&_svg]:size-4.5">
        {icon}
      </span>
      <span className="min-w-0">
        <span className="block text-xs text-muted-foreground">{label}</span>
        {value === undefined ? (
          <Skeleton className="mt-1.5 h-5 w-10" />
        ) : (
          <span className="block text-xl font-semibold tabular-nums">{value}</span>
        )}
      </span>
      {to && (
        <ArrowRightIcon className="ml-auto size-4 text-muted-foreground opacity-0 transition-opacity duration-100 group-hover:opacity-100" />
      )}
    </>
  );
  const cls = "group flex items-center gap-3 rounded-[10px] border bg-surface p-4";
  return to ? (
    <a href={to} className={`${cls} transition-colors duration-100 hover:bg-surface-2`}>
      {body}
    </a>
  ) : (
    <div className={cls}>{body}</div>
  );
}

export function Card({ title, action, children }: { title: string; action?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section className="rounded-[10px] border bg-surface">
      <div className="flex items-center justify-between gap-3 border-b px-4 py-3">
        <h2 className="text-sm font-semibold">{title}</h2>
        {action}
      </div>
      {children}
    </section>
  );
}
