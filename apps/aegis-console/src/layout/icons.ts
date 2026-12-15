import {
  ActivityIcon,
  BriefcaseIcon,
  ComponentIcon,
  FileTextIcon,
  LayoutGridIcon,
  type LucideIcon,
  PaletteIcon,
  ShieldIcon,
  UsersIcon,
} from "lucide-react";
import type { Icon } from "./nav";

export const NAV_ICONS: Record<Icon, LucideIcon> = {
  orgs: BriefcaseIcon,
  apps: LayoutGridIcon,
  users: UsersIcon,
  audit: FileTextIcon,
  health: ActivityIcon,
  security: ShieldIcon,
  appearance: PaletteIcon,
  components: ComponentIcon,
};
