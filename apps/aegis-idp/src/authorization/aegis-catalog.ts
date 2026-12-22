// The Aegis permissions: what a person may do in Aegis itself, in the console and the management API. They come from
// access to Aegis (an admin, or groups) and, inside a company, from the role there. Spec: 2026-12-19-access-groups-design.
import type { OrgRole } from "./policy";

/**
 * `platform`: about Aegis as a whole (create orgs, the app catalog, every user); never through a company role.
 * `org`: counts in the company it was held in; held through a group of Aegis, in every one.
 */
export type Scope = "platform" | "org";

export const AEGIS_PERMISSIONS = {
  "orgs:create": "platform",
  "orgs:suspend": "platform",
  "orgs.entitlements:manage": "platform",
  "catalog:read": "platform",
  "catalog:manage": "platform",
  "users:create": "platform",
  "users:update": "platform",
  "users:suspend": "platform",
  "users:delete": "platform",
  "users.password:reset": "platform",
  "users.factors:reset": "platform",
  "users.avatar:manage": "platform",
  "health:read": "platform",
  "logs:read": "platform",
  "permissions:manage": "platform",
  "orgs:update": "org",
  "members:read": "org",
  "members:invite": "org",
  "members:manage": "org",
  "members.roles:manage": "org",
  "access:assign": "org",
  "access:assign_all": "org",
  "access.grants:manage": "org",
  "users:read": "org",
  "audit:read": "org",
} as const satisfies Record<string, Scope>;

export type AegisPermission = keyof typeof AEGIS_PERMISSIONS;
export const ALL_PERMISSIONS = Object.keys(AEGIS_PERMISSIONS) as AegisPermission[];
export const ORG_PERMISSIONS = ALL_PERMISSIONS.filter((p) => AEGIS_PERMISSIONS[p] === "org");
/** holding one of these in Aegis opens every organization; `health:read` alone does not */
export const ABOUT_ORGS = ALL_PERMISSIONS.filter((p) => /^(orgs|members|access)[.:]/.test(p));
/** who works with these needs the applications' roles and permissions by name */
export const NEEDS_CATALOG: readonly AegisPermission[] = [
  "catalog:read",
  "catalog:manage",
  "orgs.entitlements:manage",
  "members:invite",
  "access:assign",
  "access.grants:manage",
];

/** What each role may do in its company on day one. After that it is data (`CompanyRole`), edited on the Aegis screen. */
export const COMPANY_ROLES: Record<OrgRole, readonly AegisPermission[]> = {
  OWNER: ORG_PERMISSIONS,
  ADMIN: ["members:read", "members:invite", "members:manage", "access:assign"],
  MEMBER: ["members:read"],
};
