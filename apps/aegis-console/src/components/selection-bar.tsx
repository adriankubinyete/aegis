import type * as React from "react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import type { Selection } from "@/lib/selection";

/** The header box of a selectable table: every row of the page, or none. */
export function SelectAllBox({ sel, label }: { sel: Selection; label: string }) {
  return <Checkbox checked={sel.state} onCheckedChange={sel.toggleAll} aria-label={label} />;
}

/** One row's box. Clicks on it never open the row. */
export function SelectBox({ sel, id, label }: { sel: Selection; id: string; label: string }) {
  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: only stops the row's own click; the checkbox is the control
    // biome-ignore lint/a11y/useKeyWithClickEvents: same (the checkbox handles the keyboard)
    <span onClick={(e) => e.stopPropagation()}>
      <Checkbox checked={sel.has(id)} onCheckedChange={(v) => sel.toggle(id, v === true)} aria-label={label} />
    </span>
  );
}

/** Shown while something is selected: how many, the bulk actions, and a way to clear. */
export function SelectionBar({ sel, noun, children }: { sel: Selection; noun: [string, string]; children: React.ReactNode }) {
  if (!sel.count) return null;
  return (
    <div className="mb-2 flex animate-enter flex-wrap items-center gap-3 rounded-lg border bg-surface-2 px-3 py-2 text-sm">
      <span className="font-medium tabular-nums">
        {sel.count} {sel.count === 1 ? noun[0] : noun[1]} selecionad{sel.count === 1 ? "o" : "os"}
      </span>
      <span className="flex flex-wrap gap-2">{children}</span>
      <Button size="sm" variant="ghost" className="ml-auto" onClick={sel.clear}>
        Limpar seleção
      </Button>
    </div>
  );
}
