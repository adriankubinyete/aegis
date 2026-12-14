import type { Permission, Role, RolePermission } from "../database";
import type { Decision, OrgRole, PolicyActor, PolicyTarget, RoleChange } from "./policy";

export type RoleWithPermissions = Role & { permissions: RolePermission[] };
export type PermissionWithKey = Permission & { key: string };
export type AppClaims = { roles: string[]; permissions: string[] };

/** The application catalog (roles, permissions) and members' per-application access. */
export interface AuthorizationService {
  assertCanReadCatalog(userId: string): Promise<void>;
  createRole(userId: string, appId: string, i: { name: string; delegable: boolean }): Promise<RoleWithPermissions>;
  listRoles(userId: string, appId: string): Promise<RoleWithPermissions[]>;
  updateRole(userId: string, roleId: string, data: { name?: string; delegable?: boolean }): Promise<RoleWithPermissions>;
  deleteRole(userId: string, roleId: string): Promise<void>;
  createPermission(userId: string, appId: string, i: { resource: string; action: string }): Promise<PermissionWithKey>;
  listPermissions(userId: string, appId: string): Promise<PermissionWithKey[]>;
  deletePermission(userId: string, permId: string): Promise<void>;
  setRolePermission(userId: string, roleId: string, permissionId: string, on: boolean): Promise<void>;
  /** Roles + full permission keys of ONE app, or null when the member has no access. */
  claimsFor(orgMemberId: string, app: { id: string; slug: string }): Promise<AppClaims | null>;
  listAccess(userId: string, orgId: string, memberId: string): Promise<{ applicationId: string; roleIds: string[] }[]>;
  /** Replaces the member's role set for one app. The policy is evaluated on the diff. */
  setAccess(userId: string, orgId: string, memberId: string, appId: string, roleIds: string[]): Promise<void>;
  removeAccess(userId: string, orgId: string, memberId: string, appId: string): Promise<void>;
  /** Policy check for the roles an invitation would grant. Returns the role rows. */
  checkInviteRoles(userId: string, orgId: string, invitedRole: OrgRole, roleIds: string[]): Promise<Role[]>;
  /** Applies already-approved roles (invitation accept). */
  grantApproved(orgId: string, memberId: string, roleIds: string[]): Promise<void>;
}

/** Every delegation rule. Pure: facts in, decision out. */
export interface PolicyService {
  isStaff(a: PolicyActor): boolean;
  createOrg(a: PolicyActor): Decision;
  suspendOrg(a: PolicyActor): Decision;
  manageEntitlements(a: PolicyActor): Decision;
  manageCatalog(a: PolicyActor): Decision;
  updateOrg(a: PolicyActor): Decision;
  suspendUser(a: PolicyActor, targetPlatformRole: OrgRole | null): Decision;
  /** Clearing a user's second factors: same reach as suspending them. */
  resetFactors(a: PolicyActor, targetPlatformRole: OrgRole | null): Decision;
  inviteMember(a: PolicyActor, grant: OrgRole): Decision;
  changeOrgRole(a: PolicyActor, t: PolicyTarget, next: OrgRole): Decision;
  /** suspend or remove a member */
  disableMember(a: PolicyActor, t: PolicyTarget): Decision;
  /** `changed` = roles added or removed by the operation (the diff, not the final set) */
  assignAppRoles(a: PolicyActor, target: { orgRole: OrgRole }, changed: RoleChange[]): Decision;
  /** Throws 403 and reports the rule to the metrics hook. */
  assert(d: Decision): void;
}
