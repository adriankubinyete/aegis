// The one way to pick or list people: a search, then rows with the face, the name and the e-mail, six at a time.
// Each row has one button (Adicionar, Tirar), or the whole row is the choice (with a ✓ when on).
import { CheckIcon, PlusIcon } from "lucide-react";
import type * as React from "react";
import { Avatar } from "@/components/avatar";
import { usePage } from "@/components/list-pager";
import { Button } from "@/components/ui/button";
import { cardClass } from "@/components/ui/card";
import { SearchInput } from "@/components/ui/search-input";
import { userAvatar } from "@/lib/avatar";
import { cn } from "@/lib/utils";
import { Loading } from "../ui";

export type Person = { userId: string; name?: string | null; email: string; avatarUpdatedAt: string | null };
type Action = { label: string; onClick: () => void; disabled?: boolean; title?: string; primary?: boolean };

export function PersonList<P extends Person>({
  people,
  loading,
  q,
  onQ,
  searchLabel = "Buscar pessoa",
  toolbar,
  action,
  pick,
  empty,
  more = 0,
  per = 6,
}: {
  people: P[];
  loading?: boolean;
  q: string;
  onQ: (q: string) => void;
  searchLabel?: string;
  /** beside the search, such as "+ Adicionar" */
  toolbar?: React.ReactNode;
  /** one button per row; null for none */
  action?: (p: P) => Action | null;
  /** the whole row is the choice */
  pick?: { on: (p: P) => boolean; onPick: (p: P) => void; disabled?: boolean };
  /** when no one is in the list */
  empty: string;
  /** how many the server has beyond the list */
  more?: number;
  per?: number;
}) {
  const page = usePage(people, per);
  return (
    <div className="grid gap-3">
      <div className="flex gap-2">
        <SearchInput
          value={q}
          onChange={(v) => (onQ(v), page.reset())}
          label={searchLabel}
          placeholder={`${searchLabel}...`}
          className="flex-1"
        />
        {toolbar}
      </div>
      {loading && !people.length ? (
        <Loading what="pessoas" shape="lines" />
      ) : (
        <div className={cn(cardClass, "overflow-hidden")}>
          <ul className="grid gap-0.5 p-1.5">
            {page.shown.map((p) => (
              <Line key={p.userId} p={p} action={action?.(p)} pick={pick} />
            ))}
            {!people.length && <li className="px-3 py-2.5 text-sm text-muted-foreground">{q ? "Ninguém com esse nome." : empty}</li>}
          </ul>
          {page.pager && <ul className="border-t">{page.pager}</ul>}
        </div>
      )}
      {more > 0 && <p className="text-xs text-muted-foreground">Mais {more === 1 ? "1 pessoa" : `${more} pessoas`}: use a busca.</p>}
    </div>
  );
}

const row = "flex items-center gap-3 rounded-lg px-2.5 py-2 text-sm transition-colors duration-100";

function Line<P extends Person>({
  p,
  action,
  pick,
}: {
  p: P;
  action?: Action | null;
  pick?: { on: (p: P) => boolean; onPick: (p: P) => void; disabled?: boolean };
}) {
  const name = p.name || p.email;
  const on = pick?.on(p);
  const body = (
    <>
      <Avatar url={userAvatar(p.userId, p.avatarUpdatedAt)} name={name} seed={p.userId} size={32} round />
      <span className="min-w-0 flex-1" title={p.name ? `${p.name} · ${p.email}` : p.email}>
        <span className="block truncate font-medium">{name}</span>
        {p.name && <span className="block truncate text-xs text-muted-foreground">{p.email}</span>}
      </span>
    </>
  );
  if (pick)
    return (
      <li>
        <button
          type="button"
          aria-pressed={on}
          disabled={pick.disabled}
          onClick={() => pick.onPick(p)}
          className={cn(row, "w-full cursor-pointer text-left hover:bg-surface-2 disabled:opacity-50", on && "bg-link/10 hover:bg-link/14")}
        >
          {body}
          {on && <CheckIcon aria-hidden className="size-4 shrink-0 text-link" />}
        </button>
      </li>
    );
  return (
    <li className={cn(row, "hover:bg-surface-2")}>
      {body}
      {action && (
        <Button
          size="sm"
          variant={action.primary ? "outline" : "ghost"}
          disabled={action.disabled}
          title={action.title}
          onClick={action.onClick}
        >
          {action.label}
        </Button>
      )}
    </li>
  );
}

/** the button beside the search of a group's members: turns the list into the people outside it and back */
export function AddToggle({ adding, onToggle, back = "Ver membros" }: { adding: boolean; onToggle: () => void; back?: string }) {
  return (
    <Button size="sm" variant={adding ? "outline" : "default"} onClick={onToggle}>
      {adding ? (
        back
      ) : (
        <>
          <PlusIcon />
          Adicionar
        </>
      )}
    </Button>
  );
}
