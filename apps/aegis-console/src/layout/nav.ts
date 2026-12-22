// Navigation model: menu items, route visibility, breadcrumb and the command palette filter. Pure: no DOM, no React.
import { BASE } from "../router";

export type Section =
  "aegis" | "overview" | "orgs" | "apps" | "users" | "audit" | "logs" | "health" | "profile" | "security" | "appearance" | "componentes";
export type Group = "Gestão" | "Registros" | "Conta" | "Plataforma";
export type Icon =
  "aegis" | "overview" | "orgs" | "apps" | "users" | "audit" | "logs" | "health" | "profile" | "security" | "appearance" | "components";

export interface NavItem {
  section: Section;
  label: string;
  group: Group;
  icon: Icon;
  /** shown and reachable only for who has access to Aegis */
  staffOnly?: boolean;
  /** shown and reachable for whoever holds this Aegis permission, in Aegis or in the org chosen in "Ver como" */
  perm?: string;
}

export const NAV: readonly NavItem[] = [
  { section: "overview", label: "Visão geral", group: "Gestão", icon: "overview" },
  { section: "orgs", label: "Organizações", group: "Gestão", icon: "orgs" },
  { section: "apps", label: "Aplicativos", group: "Gestão", icon: "apps", perm: "catalog:read" },
  { section: "users", label: "Usuários", group: "Gestão", icon: "users", perm: "users:read" },
  { section: "audit", label: "Auditoria", group: "Registros", icon: "audit", perm: "audit:read" },
  { section: "logs", label: "Logs", group: "Registros", icon: "logs", perm: "logs:read" },
  { section: "profile", label: "Perfil", group: "Conta", icon: "profile" },
  { section: "appearance", label: "Aparência", group: "Conta", icon: "appearance" },
  { section: "aegis", label: "Aegis", group: "Plataforma", icon: "aegis", perm: "permissions:manage" },
  { section: "health", label: "Saúde", group: "Plataforma", icon: "health", perm: "health:read" },
  { section: "componentes", label: "Componentes", group: "Plataforma", icon: "components", staffOnly: true },
];
export const GROUPS: readonly Group[] = ["Gestão", "Registros", "Conta", "Plataforma"];

/** A console link, e.g. /console/apps/123 (the router turns a click on it into a page change without reload). */
export const href = (section: Section, id?: string) => `${BASE}${section}${id ? `/${encodeURIComponent(id)}` : ""}`;

export interface Route {
  section: string;
  id?: string;
}
/** "/orgs/123" -> { section: "orgs", id: "123" }. Anything else in the path is ignored. */
export function parseRoute(path: string): Route {
  const [, section = "", id] = path.split("/");
  return id ? { section, id: safeDecode(id) } : { section };
}
function safeDecode(s: string) {
  try {
    return decodeURIComponent(s);
  } catch {
    return s;
  }
}

const none = () => false;
/** may this session see the item: by its permission, or by having any access to Aegis (`staff`) */
const allowed = (n: NavItem, staff: boolean | undefined, can: (p: string) => boolean) =>
  n.perm ? can(n.perm) : !n.staffOnly || staff === true;

/** Menu items for this session. `staff` is undefined while unknown: staff-only items stay hidden until it is known. */
export const visibleNav = (staff: boolean | undefined, can: (p: string) => boolean = none) => NAV.filter((n) => allowed(n, staff, can));

/** May this session open the section? Unknown sections are left to the router ("Página não encontrada."). */
export function canOpen(section: string, staff: boolean | undefined, can: (p: string) => boolean = none): boolean {
  const item = NAV.find((n) => n.section === section);
  return !item || allowed(item, staff, can);
}

export const navItem = (section: string) => NAV.find((n) => n.section === section);

export interface Crumb {
  label: string;
  href?: string;
}
/** Breadcrumb from the route: the section, then the item's name when the page shows one item. */
export function crumbs(route: Route, names: { org?: string; app?: string; user?: string }): Crumb[] {
  const item = navItem(route.section);
  if (!item) return [];
  if (!route.id) return [{ label: item.label }];
  const name = { orgs: names.org, apps: names.app, users: names.user }[route.section];
  return [{ label: item.label, href: href(item.section) }, { label: name ?? "…" }];
}

// ---------- command palette ----------
export interface Command {
  id: string;
  label: string;
  kind: "Página" | "Organização" | "Ação" | "Aparência";
  keywords?: string;
}

/** lowercase, no accents: "Organizações" matches "organizacoes" */
export const fold = (s: string) =>
  s
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase();

/** Every word of the query must appear in the label or the keywords. Order is kept. */
export function filterCommands<T extends Command>(items: readonly T[], query: string): T[] {
  const words = fold(query).split(/\s+/).filter(Boolean);
  if (words.length === 0) return [...items];
  return items.filter((i) => {
    const text = fold(`${i.label} ${i.keywords ?? ""}`);
    return words.every((w) => text.includes(w));
  });
}

/** Keeps at most `max` entries of one kind (a staff session sees every organization). */
export function capKind<T extends Command>(items: readonly T[], kind: Command["kind"], max: number): T[] {
  let n = 0;
  return items.filter((i) => i.kind !== kind || n++ < max);
}
