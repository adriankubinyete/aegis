import {
  ChevronsUpDownIcon,
  LogOutIcon,
  MonitorIcon,
  MoonIcon,
  PaletteIcon,
  SlidersHorizontalIcon,
  SunIcon,
  SwatchBookIcon,
  UserIcon,
} from "lucide-react";
import { useState } from "react";
import { Avatar } from "@/components/avatar";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { SidebarMenu, SidebarMenuButton, SidebarMenuItem } from "@/components/ui/sidebar";
import { userAvatar } from "@/lib/avatar";
import { loadAppearance, saveAppearance } from "../appearance";
import { refuseLight, wantsLight } from "../easter";
import { navigate } from "../router";
import { type Appearance, isDarkOnly, type Mode, PRESETS, type Style } from "../theme";
import { href } from "./nav";

const STYLES: { id: Style; label: string }[] = [
  { id: "modern", label: "Modern" },
  { id: "cgit", label: "cgit" },
];
const MODES: { id: Mode; label: string; Icon: typeof SunIcon }[] = [
  { id: "light", label: "Claro", Icon: SunIcon },
  { id: "dark", label: "Escuro", Icon: MoonIcon },
  { id: "system", label: "Sistema", Icon: MonitorIcon },
];

/** Sidebar footer: the signed-in user; opens profile, quick appearance options (theme, style, mode) and sign-out. */
export function UserMenu({
  user,
  onSignOut,
  signingOut,
}: {
  user?: { userId: string; name: string; email: string; avatarUpdatedAt?: string | null };
  onSignOut: () => void;
  signingOut: boolean;
}) {
  // the appearance lives in localStorage: read it fresh each time the menu opens
  const [a, setA] = useState<Appearance>(loadAppearance);
  const apply = (next: Appearance) => {
    saveAppearance(next);
    setA(next);
  };
  const name = user?.name || user?.email || "";
  return (
    <SidebarMenu>
      <SidebarMenuItem>
        <DropdownMenu onOpenChange={(open) => open && setA(loadAppearance())}>
          <DropdownMenuTrigger asChild>
            <SidebarMenuButton
              size="lg"
              tooltip={name}
              className="h-10 gap-2 data-[state=open]:bg-hover data-[state=open]:text-hover-foreground"
            >
              <Avatar url={user && userAvatar(user.userId, user.avatarUpdatedAt)} name={name} seed={user?.userId ?? name} size={26} round />
              <span className="grid min-w-0 flex-1 text-left leading-tight">
                <span className="truncate text-[13px] font-medium">{user?.name}</span>
                <span className="truncate text-[11px] text-muted-foreground">{user?.email}</span>
              </span>
              <ChevronsUpDownIcon className="ml-auto size-3.5 text-muted-foreground" />
            </SidebarMenuButton>
          </DropdownMenuTrigger>
          <DropdownMenuContent side="right" align="end" className="w-60">
            <DropdownMenuLabel className="grid gap-0.5 normal-case">
              <span className="truncate text-sm font-medium text-foreground">{user?.name}</span>
              <span className="truncate">{user?.email}</span>
            </DropdownMenuLabel>
            <DropdownMenuSeparator />
            <DropdownMenuItem onSelect={() => navigate(href("profile"))}>
              <UserIcon />
              Perfil
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuSub>
              <DropdownMenuSubTrigger>
                <SwatchBookIcon />
                Tema
              </DropdownMenuSubTrigger>
              <DropdownMenuSubContent className="max-h-80">
                <DropdownMenuRadioGroup
                  value={a.preset}
                  onValueChange={(id) => {
                    const p = PRESETS.find((x) => x.id === id);
                    if (p) apply({ ...a, preset: p.id, base: p.base });
                  }}
                >
                  {PRESETS.map((p) => (
                    <DropdownMenuRadioItem key={p.id} value={p.id} onSelect={(e) => e.preventDefault()}>
                      <span className="size-3 shrink-0 rounded-full border" style={{ background: p.base.c10 }} aria-hidden />
                      {p.name}
                    </DropdownMenuRadioItem>
                  ))}
                </DropdownMenuRadioGroup>
              </DropdownMenuSubContent>
            </DropdownMenuSub>
            <DropdownMenuSub>
              <DropdownMenuSubTrigger>
                <PaletteIcon />
                Estilo
              </DropdownMenuSubTrigger>
              <DropdownMenuSubContent>
                <DropdownMenuRadioGroup value={a.style} onValueChange={(v) => apply({ ...a, style: v as Style })}>
                  {STYLES.map((s) => (
                    <DropdownMenuRadioItem key={s.id} value={s.id} onSelect={(e) => e.preventDefault()}>
                      {s.label}
                    </DropdownMenuRadioItem>
                  ))}
                </DropdownMenuRadioGroup>
              </DropdownMenuSubContent>
            </DropdownMenuSub>
            <DropdownMenuSub>
              <DropdownMenuSubTrigger>
                <MoonIcon />
                Modo
              </DropdownMenuSubTrigger>
              <DropdownMenuSubContent>
                <DropdownMenuRadioGroup
                  value={a.mode}
                  onValueChange={(v) => (isDarkOnly(a) && wantsLight(v) ? refuseLight() : apply({ ...a, mode: v as Mode }))}
                >
                  {MODES.map(({ id, label, Icon }) => (
                    <DropdownMenuRadioItem key={id} value={id} onSelect={(e) => e.preventDefault()}>
                      <Icon />
                      {label}
                    </DropdownMenuRadioItem>
                  ))}
                </DropdownMenuRadioGroup>
              </DropdownMenuSubContent>
            </DropdownMenuSub>
            <DropdownMenuItem onSelect={() => navigate(href("appearance"))}>
              <SlidersHorizontalIcon />
              Mais opções de aparência
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem variant="destructive" onSelect={onSignOut} disabled={signingOut}>
              <LogOutIcon />
              Deslogar
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </SidebarMenuItem>
    </SidebarMenu>
  );
}
