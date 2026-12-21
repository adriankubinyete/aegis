import { XIcon } from "lucide-react";
import type * as React from "react";
import { useState } from "react";
import { Button, IconButton } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { notify } from "@/components/ui/sonner";
import type { Selection } from "@/lib/selection";
import { ApiError } from "../api";
import { apiErrorText } from "../api-errors";
import { ConfirmDialog } from "./confirm-dialog";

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

/**
 * While something is selected it takes the place of the table's toolbar (hide the toolbar with `sel.count`), at the
 * same height, so the table never moves: how many, a way to clear, and the bulk actions.
 */
export function SelectionBar({ sel, noun, children }: { sel: Selection; noun: [string, string]; children: React.ReactNode }) {
  if (!sel.count) return null;
  const one = sel.count === 1;
  return (
    <div role="toolbar" aria-label="Ações para os selecionados" className="mb-3 flex min-h-8 flex-wrap items-center gap-2 text-sm">
      <span className="flex h-8 items-center gap-1 rounded-lg border border-dashed pr-0.5 pl-2.5 font-medium tabular-nums">
        {sel.count} {one ? noun[0] : noun[1]} selecionad{one ? "o" : "os"}
        <IconButton label="Limpar seleção" onClick={sel.clear}>
          <XIcon />
        </IconButton>
      </span>
      <span aria-hidden className="h-5 w-px bg-border" />
      {children}
    </div>
  );
}

export type Refused = { name: string; why: string };

/** What a bulk action could not do, one line each, until closed. */
export function RefusedList({ refused, title, onClose }: { refused: Refused[]; title: string; onClose: () => void }) {
  if (!refused.length) return null;
  return (
    <div role="alert" className="mb-3 animate-enter rounded-lg border bg-warn-bg px-3 py-2.5 text-sm">
      <div className="flex items-center justify-between gap-3">
        <b className="font-semibold text-warn">{title}</b>
        <Button size="sm" variant="ghost" onClick={onClose}>
          Fechar
        </Button>
      </div>
      <ul className="mt-1 grid max-h-40 gap-1 overflow-y-auto">
        {refused.map((r) => (
          <li key={r.name}>
            <span className="font-medium">{r.name}</span>: {r.why}
          </li>
        ))}
      </ul>
    </div>
  );
}

export type BulkAction = {
  label: string;
  icon: React.ReactNode;
  /** the past participle, one and many: ["suspensa", "suspensas"] */
  done: [string, string];
  danger?: boolean;
  /** asks first; `word` makes the person type it */
  confirm?: { title: string; description: string; word?: string };
  run: (id: string) => Promise<unknown>;
};

/** the most one bulk action does at once: each item is its own request */
const MAX = 50;

/** Runs `fn` on each id, one after the other; what the API refuses comes back with the reason, the rest is done. */
async function runEach(ids: string[], fn: (id: string) => Promise<unknown>, nameOf: (id: string) => string) {
  const refused: Refused[] = [];
  for (const id of ids) {
    try {
      await fn(id);
    } catch (e) {
      if (!(e instanceof ApiError)) throw e;
      refused.push({ name: nameOf(id), why: apiErrorText(e) });
    }
  }
  return refused;
}

/** One action of the bar; it asks first when the action says so. */
function BulkButton({ a, busy, run }: { a: BulkAction; busy: boolean; run: () => Promise<void> }) {
  const button = (
    <Button size="sm" variant={a.danger ? "destructive" : "ghost"} disabled={busy} onClick={a.confirm ? undefined : run}>
      {a.icon}
      {a.label}
    </Button>
  );
  if (!a.confirm) return button;
  return (
    <ConfirmDialog
      trigger={button}
      title={a.confirm.title}
      description={a.confirm.description}
      confirmWord={a.confirm.word}
      actionLabel={a.label}
      onConfirm={run}
    />
  );
}

/**
 * Bulk actions done one request per item (the API has no bulk route for these). An item the API refuses does not
 * stop the others; it is listed with the reason.
 */
export function BulkActions({
  sel,
  noun,
  nameOf,
  actions,
  onDone,
}: {
  sel: Selection;
  noun: [string, string];
  nameOf: (id: string) => string;
  actions: BulkAction[];
  onDone: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [refused, setRefused] = useState<{ title: string; list: Refused[] }>({ title: "", list: [] });
  const say = (k: number, done: [string, string]) => (k === 1 ? `1 ${noun[0]} ${done[0]}` : `${k} ${noun[1]} ${done[1]}`);
  const run = async (a: BulkAction) => {
    setBusy(true);
    try {
      const ids = sel.ids;
      const list = await runEach(ids, a.run, nameOf);
      const n = ids.length - list.length;
      if (n) notify("success", `${say(n, a.done)}.`);
      setRefused({ title: say(list.length, [`não foi ${a.done[0]}`, `não foram ${a.done[1]}`]), list });
      sel.clear();
      onDone();
    } finally {
      setBusy(false);
    }
  };
  return (
    <>
      <RefusedList refused={refused.list} title={refused.title} onClose={() => setRefused({ title: "", list: [] })} />
      <SelectionBar sel={sel} noun={noun}>
        {sel.count > MAX ? (
          <span className="px-1 text-muted-foreground">Selecione no máximo {MAX} por vez.</span>
        ) : (
          actions.map((a) => <BulkButton key={a.label} a={a} busy={busy} run={() => run(a)} />)
        )}
      </SelectionBar>
    </>
  );
}
