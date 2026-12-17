import { forbidden } from "../common/errors";
import type { AegisPermission } from "./aegis-catalog";
import { defaultPerms } from "./aegis-defaults";
import type { PolicyService } from "./contract";

export type OrgRole = "OWNER" | "ADMIN" | "MEMBER";
/** Facts about the actor relative to ONE target org. Roles are ACTIVE memberships only (null = none/suspended). */
export type PolicyActor = {
  platformRole: OrgRole | null; // actor's role in the PLATFORM org
  orgRole: OrgRole | null; // actor's role in the target org
  targetIsPlatform: boolean; // is the target org the PLATFORM org
  /** the actor's Aegis permissions in this scope (from the database); absent = the defaults of their roles */
  perms?: ReadonlySet<string>;
};
export type PolicyTarget = { orgRole: OrgRole; activeOwners: number };
export type RoleChange = { delegable: boolean; entitled: boolean };
export type Decision = { allow: true } | { allow: false; rule: string };

const ok: Decision = { allow: true };
const no = (rule: string): Decision => ({ allow: false, rule });

/** Every delegation rule lives here. Pure: facts in, decision out. */
export class RulesPolicyService implements PolicyService {
  constructor(private onDeny: (rule: string) => void = () => {}) {}

  isStaff = (a: PolicyActor) => a.platformRole === "OWNER" || a.platformRole === "ADMIN";

  /** does the actor hold this Aegis permission in the target scope */
  private has(a: PolicyActor, p: AegisPermission) {
    return (a.perms ?? defaultPerms(a)).has(p);
  }
  private need = (a: PolicyActor, p: AegisPermission, rule: string): Decision => (this.has(a, p) ? ok : no(rule));

  createOrg = (a: PolicyActor) => this.need(a, "orgs:create", "not_platform_staff");
  suspendOrg = (a: PolicyActor) => this.need(a, "orgs:suspend", "not_platform_staff");
  deleteOrg = this.suspendOrg;
  manageEntitlements = (a: PolicyActor) => this.need(a, "orgs.entitlements:manage", "not_platform_staff");
  manageCatalog = (a: PolicyActor) => this.need(a, "catalog:manage", "not_platform_staff");
  readMembers = (a: PolicyActor) => this.need(a, "members:read", "no_members_read");
  readInvitations = (a: PolicyActor) => this.need(a, "members:invite", "not_org_admin");
  updateOrg = (a: PolicyActor) => this.need(a, "orgs:update", "not_org_owner");

  /** Global user suspend/unsuspend. Platform OWNER/ADMIN accounts can only be touched by a platform OWNER (code rule). */
  suspendUser(a: PolicyActor, targetPlatformRole: OrgRole | null): Decision {
    return this.touchUser(a, targetPlatformRole, "users:suspend");
  }
  deleteUser(a: PolicyActor, targetPlatformRole: OrgRole | null): Decision {
    return this.touchUser(a, targetPlatformRole, "users:delete");
  }
  resetFactors(a: PolicyActor, targetPlatformRole: OrgRole | null): Decision {
    return this.touchUser(a, targetPlatformRole, "users.factors:reset");
  }
  /** a link that sets someone's password is control of their account */
  resetPassword(a: PolicyActor, targetPlatformRole: OrgRole | null): Decision {
    return this.touchUser(a, targetPlatformRole, "users.password:reset");
  }
  private touchUser(a: PolicyActor, targetPlatformRole: OrgRole | null, p: AegisPermission): Decision {
    if (!this.has(a, p)) return no("not_platform_staff");
    if ((targetPlatformRole === "OWNER" || targetPlatformRole === "ADMIN") && a.platformRole !== "OWNER")
      return no("admin_cannot_touch_platform_staff");
    return ok;
  }

  /** inviting as ADMIN or OWNER also needs the power to change org roles */
  inviteMember(a: PolicyActor, grant: OrgRole): Decision {
    if (!this.has(a, "members:invite")) return no("not_org_admin");
    if (a.targetIsPlatform && grant !== "MEMBER" && a.platformRole !== "OWNER") return no("platform_owner_only");
    if (grant !== "MEMBER" && !this.has(a, "members.roles:manage")) return no("admin_cannot_grant_admin_or_owner");
    return ok;
  }

  changeOrgRole(a: PolicyActor, t: PolicyTarget, next: OrgRole): Decision {
    if (!this.has(a, "members.roles:manage")) return no("not_org_owner");
    // who is staff is the platform owner's call: editing the shared Administrador role must never make staff owners
    if (a.targetIsPlatform && a.platformRole !== "OWNER") return no("platform_owner_only");
    if (t.orgRole === "OWNER" && next !== "OWNER" && t.activeOwners <= 1) return no("last_owner");
    return ok;
  }

  /** suspend or remove a member: an ADMIN or OWNER target also needs the power to change org roles */
  disableMember(a: PolicyActor, t: PolicyTarget): Decision {
    if (!this.has(a, "members:manage")) return no("not_org_admin");
    if (a.targetIsPlatform && t.orgRole !== "MEMBER" && a.platformRole !== "OWNER") return no("platform_owner_only");
    if (t.orgRole !== "MEMBER" && !this.has(a, "members.roles:manage")) return no("admin_cannot_touch_admin_or_owner");
    if (t.orgRole === "OWNER" && t.activeOwners <= 1) return no("last_owner");
    return ok;
  }

  /** `changed` = roles added or removed by the operation (the diff, not the final set) */
  assignAppRoles(a: PolicyActor, target: { orgRole: OrgRole }, changed: RoleChange[]): Decision {
    if (!this.has(a, "access:assign")) return no("not_org_admin");
    if (changed.some((c) => !c.entitled)) return no("app_not_entitled");
    if (!this.has(a, "access:assign_all")) {
      if (target.orgRole === "OWNER") return no("admin_cannot_touch_owner");
      if (changed.some((c) => !c.delegable)) return no("role_not_delegable");
    }
    return ok;
  }

  /** Direct permission grants to one member (exceptions to the roles). */
  grantPermissions(a: PolicyActor, entitled: boolean): Decision {
    if (!this.has(a, "access.grants:manage")) return no("not_org_owner");
    return entitled ? ok : no("app_not_entitled");
  }

  /** Giving Aegis roles or exceptions: the actor must hold every permission they carry (`keys`, org-scope only). */
  giveAegis(a: PolicyActor, keys: string[]): Decision {
    return keys.every((k) => this.has(a, k as AegisPermission)) ? ok : no("aegis_escalation");
  }
  /** Editing the Aegis roles themselves (create, rename, delete, matrix). */
  manageAegisRoles = (a: PolicyActor) => this.need(a, "permissions:manage", "not_permissions_manager");

  /** Throws 403 and reports the rule to the metrics hook. */
  assert(d: Decision): void {
    if (d.allow) return;
    this.onDeny(d.rule);
    throw forbidden();
  }
}
