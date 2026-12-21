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
        <ul className={cn(cardClass, "overflow-hidden")}>
          {page.shown.map((p) => (
            <Line key={p.userId} p={p} action={action?.(p)} pick={pick} />
          ))}
          {!people.length && (
            <li className="settings-row px-4 py-3 text-sm text-muted-foreground">{q ? "Ninguém com esse nome." : empty}</li>
          )}
          {page.pager}
        </ul>
      )}
      {more > 0 && <p className="text-xs text-muted-foreground">Mais {more === 1 ? "1 pessoa" : `${more} pessoas`}: use a busca.</p>}
    </div>
  );
}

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
      <Avatar url={userAvatar(p.userId, p.avatarUpdatedAt)} name={name} seed={p.userId} size={26} round />
      <span className="min-w-0 flex-1 truncate" title={p.name ? `${p.name} · ${p.email}` : p.email}>
        {name} {p.name && <span className="text-muted-foreground">{p.email}</span>}
      </span>
    </>
  );
  if (pick)
    return (
      <li className="settings-row">
        <button
          type="button"
          aria-pressed={on}
          disabled={pick.disabled}
          onClick={() => pick.onPick(p)}
          className={cn(
            "flex w-full items-center gap-3 px-4 py-2.5 text-left text-sm hover:bg-surface-2 disabled:opacity-50",
            on && "bg-link/8",
          )}
        >
          {body}
          {on && <CheckIcon aria-hidden className="size-4 shrink-0 text-link" />}
        </button>
      </li>
    );
  return (
    <li className="settings-row flex items-center gap-3 px-4 py-2.5 text-sm">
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
export function AddToggle({ adding, onToggle }: { adding: boolean; onToggle: () => void }) {
  return (
    <Button size="sm" variant={adding ? "outline" : "default"} onClick={onToggle}>
      {adding ? (
        "Ver membros"
      ) : (
        <>
          <PlusIcon />
          Adicionar
        </>
      )}
    </Button>
  );
}
