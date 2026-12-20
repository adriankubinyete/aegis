import { CheckIcon, ListFilterIcon } from "lucide-react";
import type * as React from "react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";

export type OrgRole = "OWNER" | "ADMIN" | "MEMBER";
export type Attention = "no_factor" | "no_app";
export type MemberFilter = {
  orgRole?: OrgRole;
  status?: "ACTIVE" | "SUSPENDED";
  appId?: string;
  groupId?: string;
  custom?: boolean;
  attention?: Attention;
};

const ANY = "any";
const ROLES: [OrgRole, string][] = [
  ["OWNER", "Dono"],
  ["ADMIN", "Administrador"],
  ["MEMBER", "Membro"],
];
const ATTENTION: [Attention, string][] = [
  ["no_factor", "Sem segundo fator"],
  ["no_app", "Sem aplicativo"],
];
const STATUSES: ["ACTIVE" | "SUSPENDED", string][] = [
  ["ACTIVE", "Ativo"],
  ["SUSPENDED", "Suspenso"],
];

/** how many filters are on (shown on the button) */
export const activeFilters = (f: MemberFilter) => [f.orgRole, f.status, f.appId, f.groupId, f.custom, f.attention].filter(Boolean).length;

/**
 * The small filter button next to the members search: role, status, access to an app, access group, only with exceptions. The
 * menu stays open while choosing, so several filters go in one go; the list reloads from the server on each change.
 */
export function MemberFilters({
  value,
  onChange,
  apps,
  groups,
  customCount,
  canManage,
}: {
  value: MemberFilter;
  onChange: (f: MemberFilter) => void;
  apps: { id: string; name: string }[];
  groups: { id: string; name: string }[];
  customCount: number;
  /** may see who has no second factor or no application (members:manage) */
  canManage: boolean;
}) {
  const n = activeFilters(value);
  const set = (patch: Partial<MemberFilter>) => onChange({ ...value, ...patch });
  const keepOpen = (e: Event) => e.preventDefault();
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="outline"
          aria-label={n ? `Filtros (${n} ligados)` : "Filtros"}
          className="relative size-8 shrink-0 p-0 [&_svg]:size-3.5"
        >
          <ListFilterIcon />
          {n > 0 && (
            <span className="absolute -top-1.5 -right-1.5 grid size-4 place-items-center rounded-full bg-primary text-[10px] font-semibold text-primary-foreground tabular-nums">
              {n}
            </span>
          )}
        </Button>
      </DropdownMenuTrigger>
      {/* one line per filter, its choice on the right; the options open to the side (a drawer each) */}
      <DropdownMenuContent align="end" className="w-64">
        <Drawer label="Papel" current={ROLES.find(([k]) => k === value.orgRole)?.[1]}>
          <DropdownMenuRadioGroup
            value={value.orgRole ?? ANY}
            onValueChange={(v) => set({ orgRole: v === ANY ? undefined : (v as OrgRole) })}
          >
            <DropdownMenuRadioItem value={ANY}>Todos</DropdownMenuRadioItem>
            {ROLES.map(([k, label]) => (
              <DropdownMenuRadioItem key={k} value={k}>
                {label}
              </DropdownMenuRadioItem>
            ))}
          </DropdownMenuRadioGroup>
        </Drawer>
        <Drawer label="Situação" current={STATUSES.find(([k]) => k === value.status)?.[1]}>
          <DropdownMenuRadioGroup
            value={value.status ?? ANY}
            onValueChange={(v) => set({ status: v === ANY ? undefined : (v as "ACTIVE" | "SUSPENDED") })}
          >
            <DropdownMenuRadioItem value={ANY}>Todas</DropdownMenuRadioItem>
            {STATUSES.map(([k, label]) => (
              <DropdownMenuRadioItem key={k} value={k}>
                {label}
              </DropdownMenuRadioItem>
            ))}
          </DropdownMenuRadioGroup>
        </Drawer>
        {canManage && (
          <Drawer label="Atenção" current={ATTENTION.find(([k]) => k === value.attention)?.[1]}>
            <DropdownMenuRadioGroup
              value={value.attention ?? ANY}
              onValueChange={(v) => set({ attention: v === ANY ? undefined : (v as Attention) })}
            >
              <DropdownMenuRadioItem value={ANY}>Todos</DropdownMenuRadioItem>
              {ATTENTION.map(([k, label]) => (
                <DropdownMenuRadioItem key={k} value={k}>
                  {label}
                </DropdownMenuRadioItem>
              ))}
            </DropdownMenuRadioGroup>
          </Drawer>
        )}
        {apps.length > 0 && (
          <Drawer label="Aplicativo" current={apps.find((x) => x.id === value.appId)?.name} wide>
            <DropdownMenuRadioGroup value={value.appId ?? ANY} onValueChange={(v) => set({ appId: v === ANY ? undefined : v })}>
              <DropdownMenuRadioItem value={ANY}>Qualquer um</DropdownMenuRadioItem>
              {apps.map((x) => (
                <DropdownMenuRadioItem key={x.id} value={x.id}>
                  <span className="truncate">{x.name}</span>
                </DropdownMenuRadioItem>
              ))}
            </DropdownMenuRadioGroup>
          </Drawer>
        )}
        {groups.length > 0 && (
          <Drawer label="Grupo" current={groups.find((x) => x.id === value.groupId)?.name} wide>
            <DropdownMenuRadioGroup value={value.groupId ?? ANY} onValueChange={(v) => set({ groupId: v === ANY ? undefined : v })}>
              <DropdownMenuRadioItem value={ANY}>Qualquer um</DropdownMenuRadioItem>
              {groups.map((x) => (
                <DropdownMenuRadioItem key={x.id} value={x.id}>
                  <span className="truncate">{x.name}</span>
                </DropdownMenuRadioItem>
              ))}
            </DropdownMenuRadioGroup>
          </Drawer>
        )}
        <DropdownMenuItem
          onSelect={(e) => {
            keepOpen(e);
            set({ custom: !value.custom || undefined });
          }}
        >
          <span className="flex-1">Só com exceções</span>
          {value.custom ? (
            <CheckIcon className="size-3.5 text-link" />
          ) : (
            customCount > 0 && <span className="text-xs text-muted-foreground tabular-nums">{customCount}</span>
          )}
        </DropdownMenuItem>
        {n > 0 && (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuItem onSelect={() => onChange({})}>Limpar filtros</DropdownMenuItem>
          </>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/** One filter: its name and current choice; the options open beside it. */
function Drawer({ label, current, wide, children }: { label: string; current?: string; wide?: boolean; children: React.ReactNode }) {
  return (
    <DropdownMenuSub>
      <DropdownMenuSubTrigger>
        <span className="shrink-0">{label}</span>
        <span
          className={cn("min-w-0 flex-1 truncate pl-3 text-right text-xs", current ? "text-foreground" : "text-muted-foreground")}
          title={current}
        >
          {current ?? "Todos"}
        </span>
      </DropdownMenuSubTrigger>
      <DropdownMenuSubContent className={cn(wide ? "max-h-72 w-56 overflow-y-auto" : "w-44")}>{children}</DropdownMenuSubContent>
    </DropdownMenuSub>
  );
}
