import { forbidden } from "../common/errors";
import type { AegisPermission } from "./aegis-catalog";
import type { PolicyService } from "./contract";

export type OrgRole = "OWNER" | "ADMIN" | "MEMBER";
/** Facts about the actor relative to ONE target org, or to Aegis as a whole (`orgRole` null). */
export type PolicyActor = {
  /** "Administrador total" in Aegis */
  admin: boolean;
  /** holds, through Aegis, a permission about organizations: sees every one */
  everyOrg: boolean;
  /** role in the target org: ACTIVE membership only (null = none/suspended) */
  orgRole: OrgRole | null;
  /** the Aegis permissions in this scope, from the database */
  perms: ReadonlySet<string>;
};
export type PolicyTarget = { orgRole: OrgRole; activeOwners: number };
export type RoleChange = { delegable: boolean; entitled: boolean };
export type Decision = { allow: true } | { allow: false; rule: string };

const ok: Decision = { allow: true };
const no = (rule: string): Decision => ({ allow: false, rule });

/** Every delegation rule lives here. Pure: facts in, decision out. */
export class RulesPolicyService implements PolicyService {
  constructor(private onDeny: (rule: string) => void = () => {}) {}

  /** does the actor hold this Aegis permission in the target scope */
  private has = (a: PolicyActor, p: AegisPermission) => a.admin || a.perms.has(p);
  private need = (a: PolicyActor, p: AegisPermission, rule: string): Decision => (this.has(a, p) ? ok : no(rule));

  createOrg = (a: PolicyActor) => this.need(a, "orgs:create", "no_orgs_create");
  suspendOrg = (a: PolicyActor) => this.need(a, "orgs:suspend", "no_orgs_suspend");
  deleteOrg = this.suspendOrg;
  manageEntitlements = (a: PolicyActor) => this.need(a, "orgs.entitlements:manage", "no_entitlements_manage");
  manageCatalog = (a: PolicyActor) => this.need(a, "catalog:manage", "no_catalog_manage");
  readMembers = (a: PolicyActor) => this.need(a, "members:read", "no_members_read");
  readInvitations = (a: PolicyActor) => this.need(a, "members:invite", "not_org_admin");
  updateOrg = (a: PolicyActor) => this.need(a, "orgs:update", "not_org_owner");

  /** Accounts with access to Aegis can only be touched by an admin (code rule). */
  suspendUser = (a: PolicyActor, inAegis: boolean) => this.touchUser(a, inAegis, "users:suspend");
  deleteUser = (a: PolicyActor, inAegis: boolean) => this.touchUser(a, inAegis, "users:delete");
  renameUser = (a: PolicyActor, inAegis: boolean) => this.touchUser(a, inAegis, "users:update");
  resetFactors = (a: PolicyActor, inAegis: boolean) => this.touchUser(a, inAegis, "users.factors:reset");
  /** a link that sets someone's password is control of their account */
  resetPassword = (a: PolicyActor, inAegis: boolean) => this.touchUser(a, inAegis, "users.password:reset");
  private touchUser(a: PolicyActor, inAegis: boolean, p: AegisPermission): Decision {
    if (!this.has(a, p)) return no("no_users_power");
    return inAegis && !a.admin ? no("only_admin_touches_aegis_people") : ok;
  }

  /** inviting as ADMIN or OWNER also needs the power to change org roles */
  inviteMember(a: PolicyActor, grant: OrgRole): Decision {
    if (!this.has(a, "members:invite")) return no("not_org_admin");
    if (grant !== "MEMBER" && !this.has(a, "members.roles:manage")) return no("admin_cannot_grant_admin_or_owner");
    return ok;
  }

  changeOrgRole(a: PolicyActor, t: PolicyTarget, next: OrgRole): Decision {
    if (!this.has(a, "members.roles:manage")) return no("not_org_owner");
    if (t.orgRole === "OWNER" && next !== "OWNER" && t.activeOwners <= 1) return no("last_owner");
    return ok;
  }

  /** suspend or remove a member: an ADMIN or OWNER target also needs the power to change org roles */
  disableMember(a: PolicyActor, t: PolicyTarget): Decision {
    if (!this.has(a, "members:manage")) return no("not_org_admin");
    if (t.orgRole !== "MEMBER" && !this.has(a, "members.roles:manage")) return no("admin_cannot_touch_admin_or_owner");
    if (t.orgRole === "OWNER" && t.activeOwners <= 1) return no("last_owner");
    return ok;
  }

  /**
   * `changed` = roles added or removed by the operation (the diff, not the final set). The same rule covers the access
   * groups of a company: a group is a way to give roles.
   */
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

  /** Giving, taking or changing Aegis permissions: the actor must hold every one involved (`keys`). */
  giveAegis(a: PolicyActor, keys: string[]): Decision {
    return keys.every((k) => this.has(a, k as AegisPermission)) ? ok : no("aegis_escalation");
  }
  /** Seeing and changing who may do what in Aegis. */
  manageAegis = (a: PolicyActor) => this.need(a, "permissions:manage", "not_permissions_manager");
  /** Full access is given, taken and touched only by who has it. */
  changeAegisAccess(a: PolicyActor, admin: { was: boolean; next: boolean }): Decision {
    return (admin.was || admin.next) && !a.admin ? no("only_admin_makes_admin") : ok;
  }

  /** Throws 403 and reports the rule to the metrics hook. */
  assert(d: Decision): void {
    if (d.allow) return;
    this.onDeny(d.rule);
    throw forbidden();
  }
}
