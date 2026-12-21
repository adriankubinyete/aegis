import { SearchIcon } from "lucide-react";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
} from "@/components/ui/sidebar";
import { VERSION } from "@/version";
import { Feedback } from "./Feedback";
import { NAV_ICONS } from "./icons";
import { BrandMark, Wordmark } from "./Logo";
import { GROUPS, href, visibleNav } from "./nav";
import { UserMenu } from "./UserMenu";

export function AppSidebar({
  section,
  staff,
  can,
  user,
  onSearch,
  onSignOut,
  signingOut,
}: {
  section: string;
  staff: boolean | undefined;
  /** the Aegis permissions in the chosen org (menu items that open to their holders) */
  can?: (p: string) => boolean;
  user?: { userId: string; name: string; email: string; avatarUpdatedAt?: string | null; feedbackEnabled?: boolean };
  onSearch: () => void;
  onSignOut: () => void;
  signingOut: boolean;
}) {
  const items = visibleNav(staff, can);
  return (
    <Sidebar collapsible="icon">
      <SidebarHeader className="gap-2.5 px-2 pt-2.5">
        <a href={href("orgs")} className="flex h-7 items-center gap-2 px-1 whitespace-nowrap" aria-label="Aegis: início">
          <BrandMark className="h-6" />
          <Wordmark className="h-3.5 group-data-[collapsible=icon]:hidden" />
        </a>
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton
              variant="outline"
              tooltip="Buscar (Ctrl K)"
              onClick={onSearch}
              className="bg-card text-muted-foreground"
              aria-keyshortcuts="Control+K"
            >
              <SearchIcon />
              <span>Buscar menu…</span>
              <kbd className="ml-auto rounded border px-1 font-mono text-[10px] group-data-[collapsible=icon]:hidden">Ctrl K</kbd>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarHeader>
      <SidebarContent>
        <nav aria-label="Principal">
          {GROUPS.map((g) => {
            const list = items.filter((i) => i.group === g);
            if (list.length === 0) return null;
            return (
              <SidebarGroup key={g} className="py-1">
                <SidebarGroupLabel>{g}</SidebarGroupLabel>
                <SidebarMenu>
                  {list.map((i) => {
                    const Icon = NAV_ICONS[i.icon];
                    const on = i.section === section;
                    return (
                      <SidebarMenuItem key={i.section}>
                        <SidebarMenuButton asChild isActive={on} tooltip={i.label}>
                          <a href={href(i.section)} aria-current={on ? "page" : undefined}>
                            <Icon />
                            <span>{i.label}</span>
                          </a>
                        </SidebarMenuButton>
                      </SidebarMenuItem>
                    );
                  })}
                </SidebarMenu>
              </SidebarGroup>
            );
          })}
        </nav>
      </SidebarContent>
      <SidebarFooter className="border-t p-2">
        <UserMenu user={user} onSignOut={onSignOut} signingOut={signingOut} />
        {/* the version gives way to the button; the whole of it on hover */}
        <div className="flex items-center gap-2 group-data-[collapsible=icon]:hidden">
          <p title={`v${VERSION}`} className="min-w-0 flex-1 truncate px-2 font-mono text-[10px] text-muted-foreground tabular-nums">
            v{VERSION}
          </p>
          {user?.feedbackEnabled && <Feedback />}
        </div>
      </SidebarFooter>
    </Sidebar>
  );
}
