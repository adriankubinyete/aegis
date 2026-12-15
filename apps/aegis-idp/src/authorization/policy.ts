import { forbidden } from "../common/errors";
import type { PolicyService } from "./contract";

export type OrgRole = "OWNER" | "ADMIN" | "MEMBER";
/** Facts about the actor relative to ONE target org. Roles are ACTIVE memberships only (null = none/suspended). */
export type PolicyActor = {
  platformRole: OrgRole | null; // actor's role in the PLATFORM org
  orgRole: OrgRole | null; // actor's role in the target org
  targetIsPlatform: boolean; // is the target org the PLATFORM org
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

  /** Staff have OWNER-level authority over CLIENT orgs; inside the platform org only the real role counts. */
  private eff(a: PolicyActor): OrgRole | null {
    return this.isStaff(a) && !a.targetIsPlatform ? "OWNER" : a.orgRole;
  }

  createOrg = (a: PolicyActor) => (this.isStaff(a) ? ok : no("not_platform_staff"));
  suspendOrg = this.createOrg;
  deleteOrg = this.createOrg;
  manageEntitlements = this.createOrg;
  manageCatalog = this.createOrg;
  updateOrg = (a: PolicyActor) => (this.eff(a) === "OWNER" ? ok : no("not_org_owner"));

  /** Global user suspend/unsuspend. Staff only; platform OWNER/ADMIN accounts can only be touched by a platform OWNER. */
  suspendUser(a: PolicyActor, targetPlatformRole: OrgRole | null): Decision {
    if (!this.isStaff(a)) return no("not_platform_staff");
    if ((targetPlatformRole === "OWNER" || targetPlatformRole === "ADMIN") && a.platformRole !== "OWNER")
      return no("admin_cannot_touch_platform_staff");
    return ok;
  }
  resetFactors(a: PolicyActor, targetPlatformRole: OrgRole | null): Decision {
    return this.suspendUser(a, targetPlatformRole);
  }

  inviteMember(a: PolicyActor, grant: OrgRole): Decision {
    const r = this.eff(a);
    if (r === "OWNER") return ok;
    if (r === "ADMIN") return grant === "MEMBER" ? ok : no("admin_cannot_grant_admin_or_owner");
    return no("not_org_admin");
  }

  changeOrgRole(a: PolicyActor, t: PolicyTarget, next: OrgRole): Decision {
    if (this.eff(a) !== "OWNER") return no("not_org_owner");
    if (t.orgRole === "OWNER" && next !== "OWNER" && t.activeOwners <= 1) return no("last_owner");
    return ok;
  }

  /** suspend or remove a member */
  disableMember(a: PolicyActor, t: PolicyTarget): Decision {
    const r = this.eff(a);
    if (r === "OWNER") return t.orgRole === "OWNER" && t.activeOwners <= 1 ? no("last_owner") : ok;
    if (r === "ADMIN") return t.orgRole === "MEMBER" ? ok : no("admin_cannot_touch_admin_or_owner");
    return no("not_org_admin");
  }

  /** `changed` = roles added or removed by the operation (the diff, not the final set) */
  assignAppRoles(a: PolicyActor, target: { orgRole: OrgRole }, changed: RoleChange[]): Decision {
    const r = this.eff(a);
    if (r !== "OWNER" && r !== "ADMIN") return no("not_org_admin");
    if (changed.some((c) => !c.entitled)) return no("app_not_entitled");
    if (r === "ADMIN") {
      if (target.orgRole === "OWNER") return no("admin_cannot_touch_owner");
      if (changed.some((c) => !c.delegable)) return no("role_not_delegable");
    }
    return ok;
  }

  /**
   * Direct permission grants to one member (exceptions to the roles): org OWNER or platform staff only. There is no
   * "delegable" flag on a single permission, so an org ADMIN cannot grant them.
   */
  grantPermissions(a: PolicyActor, entitled: boolean): Decision {
    if (this.eff(a) !== "OWNER") return no("not_org_owner");
    return entitled ? ok : no("app_not_entitled");
  }

  /** Throws 403 and reports the rule to the metrics hook. */
  assert(d: Decision): void {
    if (d.allow) return;
    this.onDeny(d.rule);
    throw forbidden();
  }
}
