// "Zona de perigo" at the foot of a page's overview: the heavy actions (suspend, delete), each one row in a red-tinted box.
import { TriangleAlertIcon } from "lucide-react";
import type { ReactNode } from "react";

export function DangerZone({ children }: { children: ReactNode }) {
  return (
    <section className="mt-10">
      <h2 className="mb-4 pl-4 text-base font-semibold">Zona de perigo</h2>
      <ul
        aria-label="Zona de perigo"
        className="divide-y divide-danger-solid/30 overflow-hidden rounded-xl border border-danger-solid/45 bg-destructive-bg/70"
      >
        {children}
      </ul>
    </section>
  );
}

/** One heavy action: what it does in one sentence, and its button (which asks before it acts). */
export function DangerRow({ title, text, action }: { title: string; text: string; action: ReactNode }) {
  return (
    <li className="flex flex-wrap items-start gap-3.5 p-4 sm:flex-nowrap sm:items-center">
      <span className="grid size-7 shrink-0 place-items-center rounded-md bg-danger-solid text-danger-solid-foreground [&_svg]:size-4">
        <TriangleAlertIcon aria-hidden />
      </span>
      <div className="min-w-0 flex-1 text-sm">
        <div className="font-medium">{title}</div>
        <p className="text-muted-foreground">{text}</p>
      </div>
      <div className="shrink-0">{action}</div>
    </li>
  );
}
