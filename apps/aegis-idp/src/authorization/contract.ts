import type { Permission, Role, RolePermission } from "../database";
import type { Decision, OrgRole, PolicyActor, PolicyTarget, RoleChange } from "./policy";

/** Who and what an access change touched, readable in the audit log (names and keys, not ids). */
export interface AccessChange {
  app: string;
  member: string;
  rolesAdded: string[];
  rolesRemoved: string[];
  grantsRemoved: string[];
}
export interface GrantChange {
  app: string;
  member: string;
  added: string[];
  removed: string[];
  /** grants after the change */
  now: string[];
}

/** What one matrix save changed in one role (ids for the API answer, keys + name for the audit). */
export interface MatrixChange {
  roleId: string;
  role: string;
  added: string[];
  removed: string[];
  addedKeys: string[];
  removedKeys: string[];
}

export type RoleWithPermissions = Role & { permissions: RolePermission[] };
export type PermissionWithKey = Permission & { key: string };
export type AppClaims = { roles: string[]; permissions: string[] };

/** The application catalog (roles, permissions) and members' per-application access. */
export interface AuthorizationService {
  assertCanReadCatalog(userId: string): Promise<void>;
  /** Boot only: the aegis permissions and system roles; a role's permissions are seeded once, never overwritten. */
  ensureSystemCatalog(appId: string): Promise<void>;
  createRole(userId: string, appId: string, i: { name: string; delegable: boolean }): Promise<RoleWithPermissions>;
  listRoles(userId: string, appId: string): Promise<RoleWithPermissions[]>;
  updateRole(userId: string, roleId: string, data: { name?: string; delegable?: boolean }): Promise<RoleWithPermissions>;
  deleteRole(userId: string, roleId: string): Promise<{ applicationId: string | null }>;
  createPermission(userId: string, appId: string, i: { resource: string; action: string }): Promise<PermissionWithKey>;
  listPermissions(userId: string, appId: string): Promise<PermissionWithKey[]>;
  deletePermission(userId: string, permId: string): Promise<{ applicationId: string | null }>;
  /** Deletes the listed permissions of the app, or a whole resource branch (`panel` takes `panel.*` too); returns the keys. */
  deletePermissions(userId: string, appId: string, by: { permissionIds?: string[]; resource?: string }): Promise<string[]>;
  /** Deletes roles of the app (never a system role); returns their names. */
  deleteRoles(userId: string, appId: string, roleIds: string[]): Promise<string[]>;
  setRolePermission(userId: string, roleId: string, permissionId: string, on: boolean): Promise<void>;
  /** Sets the exact permission set of each listed role of one app, in one transaction; other roles are untouched. */
  setMatrix(userId: string, appId: string, roles: { roleId: string; permissionIds: string[] }[]): Promise<MatrixChange[]>;
  /** Roles + full permission keys of ONE app, or null when the member has no access. */
  claimsFor(orgMemberId: string, app: { id: string; slug: string }): Promise<AppClaims | null>;
  /** What these memberships open, by app name (never the aegis app). `open` false: suspended by the app, or the app itself is. */
  appsOf(
    memberIds: string[],
  ): Promise<{ memberId: string; id: string; name: string; iconUrl: string | null; roles: string[]; open: boolean }[]>;
  listAccess(
    userId: string,
    orgId: string,
    memberId: string,
  ): Promise<{ applicationId: string; suspendedByApp: boolean; roleIds: string[]; permissionIds: string[] }[]>;
  /** Replaces the member's role set for one app. The policy is evaluated on the diff. */
  /** Returns what changed, by role name (for the audit). */
  setAccess(userId: string, orgId: string, memberId: string, appId: string, roleIds: string[]): Promise<AccessChange>;
  /** Removes the access record (roles and direct grants); returns what was lost. */
  removeAccess(userId: string, orgId: string, memberId: string, appId: string): Promise<AccessChange>;
  /** Sets the member's direct permission grants in one app (exceptions to the roles). OWNER / staff only. */
  setGrants(userId: string, orgId: string, memberId: string, appId: string, permissionIds: string[]): Promise<GrantChange>;
  /** Policy check for the roles an invitation would grant. Returns the role rows. `again`: an invitation made before, whose
   *  deleted roles and apps no longer released are left out (accepting skips them too). */
  checkInviteRoles(userId: string, orgId: string, invitedRole: OrgRole, roleIds: string[], again?: boolean): Promise<Role[]>;
  /** Applies already-approved roles (invitation accept). */
  grantApproved(orgId: string, memberId: string, roleIds: string[]): Promise<void>;
}

/** What a person may do in the Aegis console (`aegis:*` keys without the prefix), read from the database. */
export interface AegisPermissionsService {
  /** in one org, or at platform scope with `null`; computed on every call, never cached */
  scope(userId: string, orgId: string | null): Promise<Set<string>>;
  /** the org-scope permissions an org role carries (its system role: Dono, Administrador, Membro) */
  roleKeys(orgRole: "OWNER" | "ADMIN" | "MEMBER"): Promise<string[]>;
}

/** Every delegation rule. Pure: facts in, decision out. */
export interface PolicyService {
  isStaff(a: PolicyActor): boolean;
  createOrg(a: PolicyActor): Decision;
  suspendOrg(a: PolicyActor): Decision;
  deleteOrg(a: PolicyActor): Decision;
  manageEntitlements(a: PolicyActor): Decision;
  manageCatalog(a: PolicyActor): Decision;
  readMembers(a: PolicyActor): Decision;
  readInvitations(a: PolicyActor): Decision;
  updateOrg(a: PolicyActor): Decision;
  suspendUser(a: PolicyActor, targetPlatformRole: OrgRole | null): Decision;
  /** Clearing a user's second factors: same reach as suspending them. */
  deleteUser(a: PolicyActor, targetPlatformRole: OrgRole | null): Decision;
  resetFactors(a: PolicyActor, targetPlatformRole: OrgRole | null): Decision;
  /** platform OWNER/ADMIN accounts: a platform OWNER only */
  resetPassword(a: PolicyActor, targetPlatformRole: OrgRole | null): Decision;
  inviteMember(a: PolicyActor, grant: OrgRole): Decision;
  changeOrgRole(a: PolicyActor, t: PolicyTarget, next: OrgRole): Decision;
  /** suspend or remove a member */
  disableMember(a: PolicyActor, t: PolicyTarget): Decision;
  /** `changed` = roles added or removed by the operation (the diff, not the final set) */
  assignAppRoles(a: PolicyActor, target: { orgRole: OrgRole }, changed: RoleChange[]): Decision;
  grantPermissions(a: PolicyActor, entitled: boolean): Decision;
  /** giving Aegis roles or exceptions: every permission they carry must be held by the actor */
  giveAegis(a: PolicyActor, keys: string[]): Decision;
  /** editing the Aegis roles themselves */
  manageAegisRoles(a: PolicyActor): Decision;
  /** Throws 403 and reports the rule to the metrics hook. */
  assert(d: Decision): void;
}
