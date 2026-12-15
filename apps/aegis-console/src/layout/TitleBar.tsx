import { CheckIcon, ChevronRightIcon, ChevronsUpDownIcon, PlusIcon } from "lucide-react";
import { Fragment } from "react";
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@/components/ui/breadcrumb";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Separator } from "@/components/ui/separator";
import { SidebarTrigger } from "@/components/ui/sidebar";
import { navigate } from "../router";
import { type Crumb, href, initials } from "./nav";

export interface OrgOption {
  id: string;
  name: string;
}

function OrgSwitcher({ orgs, current, canCreate }: { orgs?: OrgOption[]; current?: OrgOption; canCreate: boolean }) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        disabled={!orgs}
        className="flex max-w-65 min-w-0 shrink-0 items-center gap-1.75 rounded-lg border bg-card py-0.75 pr-2 pl-1 text-[13px] hover:border-muted-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:opacity-60"
      >
        <span className="grid size-5 shrink-0 place-items-center rounded-[5px] bg-primary text-[10px] font-bold text-primary-foreground">
          {current ? initials(current.name) : "…"}
        </span>
        <b className="truncate font-semibold">{current?.name ?? (orgs ? "Escolher organização" : "Carregando…")}</b>
        <ChevronsUpDownIcon className="size-3.5 shrink-0 text-muted-foreground" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="max-w-80">
        <DropdownMenuLabel>Organizações</DropdownMenuLabel>
        {orgs?.length === 0 && <div className="px-2.5 py-1.5 text-muted-foreground">Nenhuma organização.</div>}
        {orgs?.map((o) => (
          <DropdownMenuItem key={o.id} onSelect={() => navigate(href("orgs", o.id))}>
            <span className="truncate">{o.name}</span>
            {o.id === current?.id && <CheckIcon aria-label="atual" className="ml-auto text-link" />}
          </DropdownMenuItem>
        ))}
        {canCreate && (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuItem onSelect={() => navigate(href("orgs"))}>
              <PlusIcon />
              Nova organização
            </DropdownMenuItem>
          </>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/** 44px, opaque, sticky: collapse button | org switcher, breadcrumb. */
export function TitleBar({
  orgs,
  currentOrg,
  canCreateOrg,
  trail,
}: {
  orgs?: OrgOption[];
  currentOrg?: OrgOption;
  canCreateOrg: boolean;
  trail: Crumb[];
}) {
  return (
    <header className="sticky top-0 z-20 flex h-11 shrink-0 items-center gap-2 border-b bg-background px-3.5">
      <SidebarTrigger className="text-muted-foreground" />
      <Separator orientation="vertical" className="mx-1 self-stretch data-[orientation=vertical]:h-auto" />
      <OrgSwitcher orgs={orgs} current={currentOrg} canCreate={canCreateOrg} />
      <Breadcrumb aria-label="Você está em" className="min-w-0">
        <BreadcrumbList className="flex-nowrap gap-1.75 text-[13px] whitespace-nowrap sm:gap-1.75">
          <BreadcrumbSeparator className="text-muted-foreground">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden>
              <path d="M15 4 9 20" />
            </svg>
          </BreadcrumbSeparator>
          {trail.map((c, i) => (
            <Fragment key={c.href ?? "current"}>
              {i > 0 && (
                <BreadcrumbSeparator className="text-muted-foreground">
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
