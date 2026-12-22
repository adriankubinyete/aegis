import { CheckIcon, ChevronRightIcon, ChevronsUpDownIcon, LayersIcon, PlusIcon } from "lucide-react";
import { Fragment, useState } from "react";
import { Avatar } from "@/components/avatar";
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@/components/ui/breadcrumb";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList, CommandSeparator } from "@/components/ui/command";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Separator } from "@/components/ui/separator";
import { SidebarTrigger } from "@/components/ui/sidebar";
import { orgIcon } from "@/lib/avatar";
import { cn } from "@/lib/utils";
import { setOrgScope } from "../org-scope";
import { navigate } from "../router";
import { type Crumb, href } from "./nav";

export interface OrgOption {
  id: string;
  name: string;
  iconUpdatedAt?: string | null;
}

/**
 * The org every table is filtered to: what a member of it would see. Who has access to Aegis can also pick "Todas"; a member
 * always has one chosen. Picking one only filters: it never changes the page being viewed.
 */
function OrgSwitcher({ orgs, current, staff }: { orgs?: OrgOption[]; current?: OrgOption; staff: boolean }) {
  // only the filter changes: the page being viewed stays (an org's page is not the "Ver como" choice)
  const pick = (id: string | null) => setOrgScope(id);
  const [open, setOpen] = useState(false);
  const choose = (fn: () => void) => (fn(), setOpen(false));
  const check = (on: boolean) => <CheckIcon aria-hidden className={cn("ml-auto size-4 shrink-0 text-link", !on && "opacity-0")} />;
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger
        disabled={!orgs}
        aria-label="Ver como"
        className="flex max-w-65 min-w-0 shrink-0 items-center gap-1.75 rounded-lg border bg-card py-0.75 pr-2 pl-1 text-[13px] hover:border-muted-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:opacity-60"
      >
        {current ? (
          <Avatar url={orgIcon(current)} name={current.name} seed={current.id} size={20} />
        ) : (
          <span className="grid size-5 shrink-0 place-items-center rounded-[5px] bg-surface-2 text-muted-foreground [&_svg]:size-3">
            <LayersIcon />
          </span>
        )}
        <b className="truncate font-semibold">{current?.name ?? (orgs ? "Todas as organizações" : "Carregando…")}</b>
        <ChevronsUpDownIcon className="size-3.5 shrink-0 text-muted-foreground" />
      </PopoverTrigger>
      <PopoverContent align="start" className="w-72 p-0">
        <Command defaultValue={current?.id ?? "all"}>
          <CommandInput placeholder="Buscar organização..." maxLength={100} className="h-10 text-sm" />
          <CommandList className="max-h-80">
            <CommandEmpty>Nenhuma organização.</CommandEmpty>
            <CommandGroup heading="Ver como">
              {staff && (
                <CommandItem value="all" keywords={["Todas as organizações"]} onSelect={() => choose(() => setOrgScope(null))}>
                  <span className="grid size-5.5 shrink-0 place-items-center rounded-[5px] bg-surface-2 text-muted-foreground [&_svg]:size-3">
                    <LayersIcon />
                  </span>
                  <span className="truncate">Todas as organizações</span>
                  {check(!current)}
                </CommandItem>
              )}
              {orgs?.map((o) => (
                <CommandItem key={o.id} value={o.id} keywords={[o.name]} onSelect={() => choose(() => setOrgScope(o.id))}>
                  <Avatar url={orgIcon(o)} name={o.name} seed={o.id} size={22} />
                  <span className="truncate">{o.name}</span>
                  {check(o.id === current?.id)}
                </CommandItem>
              ))}
            </CommandGroup>
            {staff && (
              <>
                <CommandSeparator />
                <CommandGroup>
                  <CommandItem value="new" keywords={["Nova organização"]} onSelect={() => choose(() => navigate(href("orgs")))}>
                    <PlusIcon />
                    Nova organização
                  </CommandItem>
                </CommandGroup>
              </>
            )}
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}

/** 44px, opaque, sticky: collapse button | org switcher, breadcrumb. */
export function TitleBar({
  orgs,
  currentOrg,
  staff,
  trail,
}: {
  orgs?: OrgOption[];
  currentOrg?: OrgOption;
  staff: boolean;
  trail: Crumb[];
}) {
  return (
    <header className="sticky top-0 z-20 flex h-11 shrink-0 items-center gap-2 border-b bg-background px-3.5">
      <SidebarTrigger className="text-muted-foreground" />
      <Separator orientation="vertical" className="mx-1 self-stretch data-[orientation=vertical]:h-auto" />
      <OrgSwitcher orgs={orgs} current={currentOrg} staff={staff} />
      <Breadcrumb aria-label="Você está em" className="min-w-0">
        <BreadcrumbList className="flex-nowrap gap-1 text-[13px] whitespace-nowrap sm:gap-1">
          <BreadcrumbSeparator className="text-muted-foreground">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden>
              <path d="M15 4 9 20" />
            </svg>
          </BreadcrumbSeparator>
          {trail.map((c, i) => (
            <Fragment key={c.href ?? "current"}>
              {i > 0 && (
                <BreadcrumbSeparator className="text-muted-foreground [&>svg]:size-3">
                  <ChevronRightIcon />
                </BreadcrumbSeparator>
              )}
              <BreadcrumbItem className="min-w-0">
                {c.href ? (
                  <BreadcrumbLink href={c.href} className="rounded-sm px-0.5">
                    {c.label}
                  </BreadcrumbLink>
                ) : (
                  <BreadcrumbPage className="truncate font-medium">{c.label}</BreadcrumbPage>
                )}
              </BreadcrumbItem>
            </Fragment>
          ))}
        </BreadcrumbList>
      </Breadcrumb>
    </header>
  );
}
