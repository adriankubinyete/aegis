import { BriefcaseIcon, LogOutIcon, MoonIcon, PaletteIcon, PanelLeftIcon, SunIcon } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import {
  Command as Cmdk,
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import { useSidebar } from "@/components/ui/sidebar";
import { loadAppearance, saveAppearance } from "../appearance";
import { navigate } from "../router";
import { NAV_ICONS } from "./icons";
import { type Command, capKind, filterCommands, href, visibleNav } from "./nav";
import type { OrgOption } from "./TitleBar";

/** the palette's search box: a short query is all it needs */
export const PALETTE_QUERY_MAX = 80;

interface Entry extends Command {
  icon: React.ElementType;
  run: () => void;
}

const ORGS_SHOWN = 20;
const HEADING: Record<Command["kind"], string> = { Página: "Páginas", Organização: "Organizações", Ação: "Ações", Aparência: "Aparência" };

const go = navigate;

/** Ctrl K / Cmd K anywhere opens it. */
export function useCommandShortcut(open: () => void) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        open();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);
}

export function CommandPalette({
  open,
  onOpenChange,
  staff,
  can,
  orgs,
  onSignOut,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  staff: boolean | undefined;
  can?: (p: string) => boolean;
  orgs?: OrgOption[];
  onSignOut: () => void;
}) {
  const [q, setQ] = useState("");
  const { toggleSidebar } = useSidebar();

  // biome-ignore lint/correctness/useExhaustiveDependencies: the appearance is read fresh each time the palette opens
  const entries = useMemo<Entry[]>(() => {
    const a = loadAppearance();
    const pages: Entry[] = visibleNav(staff, can).map((n) => ({
      id: `page:${n.section}`,
      label: n.label,
      kind: "Página",
      icon: NAV_ICONS[n.icon],
      run: () => go(href(n.section)),
    }));
    const orgItems: Entry[] = (orgs ?? []).map((o) => ({
      id: `org:${o.id}`,
      label: o.name,
      kind: "Organização",
      icon: BriefcaseIcon,
      run: () => go(href("orgs", o.id)),
    }));
    const other = a.style === "cgit" ? "modern" : "cgit";
    const dark = a.mode === "dark" || (a.mode === "system" && matchMedia("(prefers-color-scheme: dark)").matches);
    const actions: Entry[] = [
      {
        id: "style",
        label: `Usar o estilo ${other}`,
        kind: "Aparência",
        keywords: "tema visual",
        icon: PaletteIcon,
        run: () => saveAppearance({ ...a, style: other }),
      },
      {
        id: "mode",
        label: dark ? "Usar o modo claro" : "Usar o modo escuro",
        kind: "Aparência",
        keywords: "tema cor",
        icon: dark ? SunIcon : MoonIcon,
        run: () => saveAppearance({ ...a, mode: dark ? "light" : "dark" }),
      },
      {
        id: "sidebar",
        label: "Recolher ou abrir o menu",
        kind: "Ação",
        keywords: "barra lateral",
        icon: PanelLeftIcon,
        run: toggleSidebar,
      },
      { id: "signout", label: "Deslogar", kind: "Ação", keywords: "sair logout encerrar sessão", icon: LogOutIcon, run: onSignOut },
    ];
    return [...pages, ...orgItems, ...actions];
  }, [staff, can, orgs, toggleSidebar, onSignOut, open]);

  const shown = capKind(filterCommands(entries, q), "Organização", ORGS_SHOWN);
  const kinds = [...new Set(shown.map((e) => e.kind))];

  const change = (o: boolean) => {
    if (o) setQ("");
    onOpenChange(o);
  };
  const run = (e: Entry) => {
    change(false);
    e.run();
  };

  return (
    <CommandDialog open={open} onOpenChange={change} title="Buscar páginas e ações">
      <Cmdk shouldFilter={false} loop>
        <CommandInput placeholder="Buscar páginas e ações…" maxLength={PALETTE_QUERY_MAX} value={q} onValueChange={setQ} />
        <CommandList>
          <CommandEmpty>Nada encontrado.</CommandEmpty>
          {kinds.map((k) => (
            <CommandGroup key={k} heading={HEADING[k]}>
              {shown
                .filter((e) => e.kind === k)
                .map((e) => (
                  <CommandItem key={e.id} value={e.id} onSelect={() => run(e)}>
                    <e.icon />
                    <span className="truncate">{e.label}</span>
                  </CommandItem>
                ))}
            </CommandGroup>
          ))}
        </CommandList>
      </Cmdk>
    </CommandDialog>
  );
}
