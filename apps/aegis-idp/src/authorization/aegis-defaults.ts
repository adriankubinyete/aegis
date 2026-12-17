// What a person holds on day one, from their roles alone (the seeded system roles). The policy falls back to this
// when it gets no permission set; /admin/me/permissions answers with it until the roles are read from the database.

import { AEGIS_PERMISSIONS, type AegisPermission, ALL_PERMISSIONS, SYSTEM_ROLES } from "./aegis-catalog";
import type { PolicyActor } from "./policy";

const ROLE_KEY = { OWNER: "OWNER", ADMIN: "ADMIN", MEMBER: "MEMBER" } as const;

/**
 * The actor's permissions in the target scope:
 * - platform OWNER: everything, always (the lockout floor);
 * - inside the platform org: only what their org role there gives (staff powers never apply to the platform org);
 * - a client org: what platform staff hold, plus their own org role there (org-scope permissions only);
 * - no target org (`orgRole` null, not the platform org): what they hold through the platform.
 */
export function defaultPerms(a: PolicyActor): Set<AegisPermission> {
  if (a.platformRole === "OWNER") return new Set(ALL_PERMISSIONS);
  const out = new Set<AegisPermission>();
  const add = (ps: readonly AegisPermission[], onlyOrg: boolean) => {
    for (const p of ps) if (!onlyOrg || AEGIS_PERMISSIONS[p] === "org") out.add(p);
  };
  if (a.targetIsPlatform) {
    if (a.orgRole) add(SYSTEM_ROLES[ROLE_KEY[a.orgRole]].perms, true);
    return out;
  }
  if (a.platformRole === "ADMIN") add(SYSTEM_ROLES.STAFF.perms, false);
  if (a.orgRole) add(SYSTEM_ROLES[ROLE_KEY[a.orgRole]].perms, true);
  return out;
}
