import {
  ActivityIcon,
  BriefcaseIcon,
  ComponentIcon,
  FileTextIcon,
  LayoutDashboardIcon,
  LayoutGridIcon,
  type LucideIcon,
  PaletteIcon,
  ShieldCheckIcon,
  ShieldIcon,
  UserRoundIcon,
  UsersIcon,
} from "lucide-react";
import type { Icon } from "./nav";

export const NAV_ICONS: Record<Icon, LucideIcon> = {
  aegis: ShieldCheckIcon,
  overview: LayoutDashboardIcon,
  orgs: BriefcaseIcon,
  apps: LayoutGridIcon,
  users: UsersIcon,
  audit: FileTextIcon,
  health: ActivityIcon,
  profile: UserRoundIcon,
  security: ShieldIcon,
  appearance: PaletteIcon,
  components: ComponentIcon,
};
