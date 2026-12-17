// The Aegis permissions: Aegis is an application of itself (slug `aegis`). Console and management actions are decided
// by these keys, held through roles and exceptions like any other app's. Spec: 2026-12-15-aegis-permissions-design.

export const AEGIS_SLUG = "aegis";

/**
 * `platform`: counts only when held through the platform org (create orgs, the app catalog, every user).
 * `org`: counts in the org it was held in; held through the platform org, in every client org.
 */
export type Scope = "platform" | "org";

export const AEGIS_PERMISSIONS = {
  "orgs:create": "platform",
  "orgs:suspend": "platform",
  "orgs.entitlements:manage": "platform",
  "catalog:read": "platform",
  "catalog:manage": "platform",
  "users:create": "platform",
  "users:suspend": "platform",
  "users:delete": "platform",
  "users.password:reset": "platform",
  "users.factors:reset": "platform",
  "users.avatar:manage": "platform",
  "health:read": "platform",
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

/** The full key, as stored and as tokens carry app permissions: `aegis:<resource>:<action>`. */
export const aegisKey = (p: AegisPermission) => `${AEGIS_SLUG}:${p}`;
export const parsePermission = (p: AegisPermission) => {
  const [resource, action] = p.split(":") as [string, string];
  return { resource, action };
};

/** The roles the code knows. Org roles map to the first three; platform ADMINs hold STAFF. */
export type SystemKey = "OWNER" | "ADMIN" | "MEMBER" | "STAFF";

/**
 * What each system role holds when it is created. After that the role is data: platform staff edit it in the matrix.
 * These are today's fixed rules, so day one changes nothing, plus what the org OWNER was asked to get: their own
 * company's users and audit.
 */
export const SYSTEM_ROLES: Record<SystemKey, { name: string; perms: readonly AegisPermission[] }> = {
  OWNER: { name: "Dono", perms: ORG_PERMISSIONS },
  ADMIN: { name: "Administrador", perms: ["members:read", "members:invite", "members:manage", "access:assign"] },
  MEMBER: { name: "Membro", perms: ["members:read"] },
  STAFF: { name: "Equipe da plataforma", perms: ALL_PERMISSIONS },
};
