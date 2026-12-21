import { CheckIcon, ChevronsUpDownIcon, LayersIcon } from "lucide-react";
import { useState } from "react";
import { Avatar } from "@/components/avatar";
import { CopyField } from "@/components/copy-button";
import { Badge } from "@/components/ui/badge";
import { cardClass } from "@/components/ui/card";
import { Command, CommandEmpty, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { orgIcon } from "@/lib/avatar";
import { plural } from "@/lib/chart";
import { cn } from "@/lib/utils";
import type { Res } from "../api";
import { Wordmark } from "../layout/Logo";

export type MyOrg = Res<"/me/orgs", "get">[number];
export const ORG_ROLE_LABEL: Record<MyOrg["orgRole"], string> = { OWNER: "Dono", ADMIN: "Administrador", MEMBER: "Membro" };
const ALL = "all";
const day = (d: string) => new Date(d).toLocaleDateString("pt-BR");

const AllIcon = ({ size }: { size: number }) => (
  <span
    style={{ width: size, height: size, borderRadius: Math.round(size * 0.24) }}
    className="grid shrink-0 place-items-center bg-foreground/9 text-muted-foreground"
  >
    <LayersIcon style={{ width: size * 0.5, height: size * 0.5 }} />
  </span>
);

/** The company on the badge, or all of them. */
function OrgLine({ org, count }: { org: MyOrg | undefined; count: number }) {
  return (
    <span key={org?.id ?? ALL} className="flex min-w-0 flex-1 animate-enter items-center gap-3">
      {org ? <Avatar url={orgIcon(org)} name={org.name} seed={org.id} size={36} /> : <AllIcon size={36} />}
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-medium">{org ? org.name : "Todas as organizações"}</span>
        <span className="block text-xs text-muted-foreground">
          {org ? `desde ${day(org.since)}` : plural(count, "organização", "organizações")}
        </span>
      </span>
      {org && !org.active && <Badge tone="error">Suspenso</Badge>}
    </span>
  );
}

type Pick = { orgs: MyOrg[]; org: MyOrg | undefined; onPick: (id: string | undefined) => void };

/** The company line, which opens the list to pick one (or all again). With a single company there is nothing to pick. */
function OrgPicker({ orgs, org, onPick }: Pick) {
  const [open, setOpen] = useState(false);
  if (orgs.length === 0) return null;
  const line = "flex w-full items-center gap-3 border-t px-5 py-4 text-left";
  if (orgs.length === 1)
    return (
      <div className={line}>
        <OrgLine org={orgs[0]} count={1} />
      </div>
    );
  const pick = (id?: string) => (onPick(id), setOpen(false));
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger
        title="Escolher a organização"
        className={cn(
          line,
          "transition-colors duration-100 hover:bg-surface-2 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring data-[state=open]:bg-surface-2",
        )}
      >
        <OrgLine org={org} count={orgs.length} />
        <ChevronsUpDownIcon className="size-4 shrink-0 text-muted-foreground" />
      </PopoverTrigger>
      <PopoverContent className="w-(--radix-popover-trigger-width) p-0">
        <Command defaultValue={org?.id ?? ALL}>
          <CommandInput placeholder="Buscar organização..." maxLength={100} className="h-10 text-sm" />
          <CommandList className="max-h-72">
            <CommandEmpty>Nenhuma organização com esse nome.</CommandEmpty>
            <CommandItem value={ALL} keywords={["Todas as organizações"]} onSelect={() => pick()}>
              <AllIcon size={22} />
              <span className="flex-1">Todas as organizações</span>
              {!org && <CheckIcon aria-label="atual" />}
            </CommandItem>
            {orgs.map((o) => (
              <CommandItem key={o.id} value={o.id} keywords={[o.name]} onSelect={() => pick(o.id)}>
                <Avatar url={orgIcon(o)} name={o.name} seed={o.id} size={22} />
                <span className="min-w-0 flex-1 truncate">{o.name}</span>
                {o.id === org?.id ? (
                  <CheckIcon aria-label="atual" />
                ) : (
                  <span className="shrink-0 text-xs text-muted-foreground">{ORG_ROLE_LABEL[o.orgRole]}</span>
                )}
              </CommandItem>
            ))}
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}

/** The person as a work badge. With a company picked, it shows the role there; with all of them, the sign-in name. */
export function PersonBadge({
  id,
  name,
  login,
  photo,
  title,
  ...pick
}: {
  id: string;
  name: string;
  login: string;
  photo: React.ReactNode;
  /** in place of the plain name (the profile puts its editable name here) */
  title?: React.ReactNode;
} & Pick) {
  const org = pick.orgs.length === 1 ? pick.orgs[0] : pick.org;
  return (
    <div className={cn(cardClass, "w-full overflow-hidden")}>
      {/* the brand band, with the hole for the strap; the wordmark in its colors for dark surfaces */}
      <div className="relative flex h-28 justify-center bg-[#1E3A8A] text-white">
        <span className="mt-3 h-2.5 w-14 rounded-full bg-background" aria-hidden />
        <span className="absolute top-10 left-5" style={{ colorScheme: "dark" }}>
          <Wordmark />
        </span>
      </div>
      <div className="-mt-12 px-5 pb-5">
        <div className="-ml-1 inline-flex rounded-full border-4 border-card bg-card">{photo}</div>
        <div className="mt-3">
          {title ?? <h1 className="text-2xl leading-tight font-semibold tracking-tight text-balance break-words">{name}</h1>}
        </div>
        <p key={org?.id ?? ALL} className="mt-1 animate-enter truncate text-sm text-muted-foreground">
          {org ? ORG_ROLE_LABEL[org.orgRole] : login}
        </p>
      </div>
      <OrgPicker {...pick} />
      {/* the whole footer copies the id: the hover block goes edge to edge, the id and its icon stay in the middle */}
      <CopyField
        value={id}
        done="ID copiado."
        label="Copiar o ID"
        className="mx-0 w-full justify-center rounded-none border-t px-3 py-3 text-muted-foreground focus-visible:-outline-offset-2"
      />
    </div>
  );
}
