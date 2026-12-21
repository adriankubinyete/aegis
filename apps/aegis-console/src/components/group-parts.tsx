// The parts of a group's row and modal shared by the access groups of Aegis and of the organizations.
import { PencilIcon } from "lucide-react";
import { useState } from "react";
import { GROUP_NAME_MAX } from "@/components/access-parts";
import { Avatar } from "@/components/avatar";
import { Input } from "@/components/ui/input";
import { notify } from "@/components/ui/sonner";
import { userAvatar } from "@/lib/avatar";
import { cn } from "@/lib/utils";
import { ActionError, useAct } from "../ui";

/** wide enough for the tabs and a list of people */
export const WIDE_MODAL = "w-[min(46rem,calc(100vw-2rem))] max-w-none sm:max-w-none";
/** the tabs of these modals keep one height, so a short tab does not shrink the modal: room for a full page of members */
export const MODAL_TABS = "flex min-h-[28rem] flex-col [&>[role=tabpanel]]:flex-1 [&>[role=tabpanel]]:content-start";

type Face = { userId: string; name?: string | null; email: string; avatarUpdatedAt: string | null };
const nameOf = (p: Face) => p.name || p.email;

/** up to five faces and "Ana, Carla, Davi e mais 45": the size of a group at a glance; total when the list is only the start */
export function Faces({ people, total = people.length }: { people: Face[]; total?: number }) {
  if (!total) return <span className="text-[13px] text-muted-foreground">Ninguém</span>;
  const names = people.slice(0, 3).map((p) => nameOf(p).split(/[\s@]+/)[0]);
  const rest = total - names.length;
  return (
    <span className="flex items-center gap-2.5">
      <span className="flex">
        {people.slice(0, 5).map((p, i) => (
          <span key={p.userId} className={cn("rounded-full ring-2 ring-card", i > 0 && "-ml-1.5")}>
            <Avatar url={userAvatar(p.userId, p.avatarUpdatedAt)} name={nameOf(p)} seed={p.userId} size={22} round />
          </span>
        ))}
      </span>
      <span className="max-w-56 truncate text-[13px] text-muted-foreground">
        {names.join(", ")}
        {rest > 0 && ` e mais ${rest}`}
      </span>
    </span>
  );
}

/** the group's name in the modal's title: a click turns it into a field, Enter or leaving it saves, Esc keeps the old one */
export function GroupName({
  name,
  save,
  onDone,
  label = "Nome do grupo",
  max = GROUP_NAME_MAX,
  saved = (n) => `Grupo renomeado para ${n}.`,
  inputClass = "h-8 text-base font-semibold",
}: {
  name: string;
  save: (name: string) => Promise<unknown>;
  onDone: () => void;
  /** for another name (a person's): its label, limit, message and size */
  label?: string;
  max?: number;
  saved?: (name: string) => string;
  inputClass?: string;
}) {
  const [editing, setEditing] = useState(false);
  const [v, setV] = useState(name);
  const act = useAct();
  const done = () => {
    const next = v.trim();
    if (!next || next === name) return (setEditing(false), setV(name));
    act.run(
      () => save(next),
      () => (setEditing(false), notify("success", saved(next)), onDone()),
    );
  };
  if (!editing)
    return (
      <button
        type="button"
        title="Renomear"
        onClick={() => (setV(name), setEditing(true))}
        className="group/name flex max-w-full -translate-x-1.5 items-center gap-2 rounded-md px-1.5 text-left hover:bg-surface-2"
      >
        <span className="truncate">{name}</span>
        <PencilIcon aria-hidden className="size-3.5 shrink-0 text-muted-foreground opacity-0 group-hover/name:opacity-100" />
      </button>
    );
  return (
    <>
      <Input
        autoFocus
        aria-label={label}
        className={inputClass}
        maxLength={max}
        value={v}
        disabled={act.busy}
        onChange={(e) => setV(e.target.value)}
        onBlur={done}
        onKeyDown={(e) => {
          if (e.key === "Enter") e.currentTarget.blur();
          if (e.key === "Escape") e.preventDefault(), e.stopPropagation(), setV(name), setEditing(false);
        }}
      />
      <ActionError error={act.error} />
    </>
  );
}
