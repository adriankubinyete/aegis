// Dashboard pieces shared by the overview pages: a number with an icon (a link when it leads to a list), and a card
// with a title row.
import { ArrowRightIcon } from "lucide-react";
import type * as React from "react";
import { CardHeader, CardTitle, cardClass, cardRowClass, Card as UiCard } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { HelpTip } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";

export function Stat({
  icon,
  label,
  value,
  to,
  help,
}: {
  icon: React.ReactNode;
  label: string;
  value: number | string | undefined;
  to?: string;
  /** what the number means: a (?) beside the label */
  help?: string;
}) {
  const body = (
    <>
      <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-foreground/9 text-muted-foreground [&_svg]:size-4.5">
        {icon}
      </span>
      <span className="min-w-0">
        <span className="flex items-center gap-1 text-xs text-muted-foreground">
          {label}
          {help && <HelpTip small text={help} label={`O que é: ${label}`} />}
        </span>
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
  const cls = `group flex items-center gap-3 p-4 ${cardClass}`;
  return to ? (
    <a href={to} className={`${cls} transition-colors duration-100 hover:bg-surface-2`}>
      {body}
    </a>
  ) : (
    <div className={cls}>{body}</div>
  );
}

export function Card({
  title,
  action,
  className,
  children,
}: {
  title: string;
  action?: React.ReactNode;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <UiCard className={className}>
      <CardHeader>
        <CardTitle>{title}</CardTitle>
        {action}
      </CardHeader>
      {children}
    </UiCard>
  );
}

/** One label/value line of a card's `<dl>` (cardListClass), with an optional control at the end. */
export function KvRow({
  label,
  help,
  children,
  action,
}: {
  label: string;
  /** one sentence in a (?) after the label */
  help?: string;
  children?: React.ReactNode;
  action?: React.ReactNode;
}) {
  return (
    <div className={cn("grid min-h-13 items-center gap-1 sm:grid-cols-[14rem_1fr_auto] sm:gap-4", cardRowClass)}>
      <dt className="flex items-center gap-1 text-muted-foreground">
        {label}
        {help && <HelpTip small text={help} label={`Sobre: ${label}`} />}
      </dt>
      <dd className="min-w-0">{children}</dd>
      {action && <dd className="flex items-center gap-2">{action}</dd>}
    </div>
  );
}
