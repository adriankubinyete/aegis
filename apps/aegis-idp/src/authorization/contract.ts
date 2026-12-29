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
  createRole(userId: string, appId: string, i: { name: string; delegable: boolean }): Promise<RoleWithPermissions>;
  listRoles(userId: string, appId: string): Promise<RoleWithPermissions[]>;
  updateRole(userId: string, roleId: string, data: { name?: string; delegable?: boolean }): Promise<RoleWithPermissions>;
  deleteRole(userId: string, roleId: string): Promise<{ applicationId: string | null }>;
  createPermission(userId: string, appId: string, i: { resource: string; action: string }): Promise<PermissionWithKey>;
  listPermissions(userId: string, appId: string): Promise<PermissionWithKey[]>;
  deletePermission(userId: string, permId: string): Promise<{ applicationId: string | null }>;
  /** Deletes the listed permissions of the app, or a whole resource branch (`panel` takes `panel.*` too); returns the keys. */
  deletePermissions(userId: string, appId: string, by: { permissionIds?: string[]; resource?: string }): Promise<string[]>;
  /** Deletes roles of the app returns their names. */
  deleteRoles(userId: string, appId: string, roleIds: string[]): Promise<string[]>;
  setRolePermission(userId: string, roleId: string, permissionId: string, on: boolean): Promise<void>;
  /** Sets the exact permission set of each listed role of one app, in one transaction; other roles are untouched. */
  setMatrix(userId: string, appId: string, roles: { roleId: string; permissionIds: string[] }[]): Promise<MatrixChange[]>;
  /** Roles + full permission keys of ONE app, given directly or by the access groups (the sum); null without access. Both
   *  empty for an INTEGRATED app. */
  claimsFor(orgMemberId: string, app: { id: string; slug: string }): Promise<AppClaims | null>;
  /** What these memberships open, directly or by a group, by app name. `open` false: suspended by the app, or the app itself is. */
  appsOf(
    memberIds: string[],
  ): Promise<{ memberId: string; id: string; name: string; iconUrl: string | null; roles: string[]; open: boolean }[]>;
  listAccess(
    userId: string,
    orgId: string,
    memberId: string,
  ): Promise<
    {
      applicationId: string;
      suspendedByApp: boolean;
      everyone: boolean;
      direct: boolean;
      roleIds: string[];
      permissionIds: string[];
      groups: { id: string; name: string; roleIds: string[] }[];
    }[]
  >;
  /** Replaces the member's role set for one app. The policy is evaluated on the diff. */
  /** Returns what changed, by role name (for the audit). */
  setAccess(userId: string, orgId: string, memberId: string, appId: string, roleIds: string[]): Promise<AccessChange>;
  /** Removes the access record (roles and direct grants); returns what was lost. 409 while every member enters the app. */
  removeAccess(userId: string, orgId: string, memberId: string, appId: string): Promise<AccessChange>;
  /** Sets the member's direct permission grants in one app (exceptions to the roles). Needs access.grants:manage. */
  setGrants(userId: string, orgId: string, memberId: string, appId: string, permissionIds: string[]): Promise<GrantChange>;
  /** Policy check for the roles an invitation would grant. Returns the role rows. `again`: an invitation made before, whose
   *  deleted roles and apps no longer released are left out (accepting skips them too). */
  checkInviteRoles(userId: string, orgId: string, invitedRole: OrgRole, roleIds: string[], again?: boolean): Promise<Role[]>;
  /** Applies already-approved roles (invitation accept). `invitedBy`: the application that invited, which opens even with no role. */
  grantApproved(orgId: string, memberId: string, roleIds: string[], invitedBy: string | null): Promise<void>;
}

export type AegisGroupView = { id: string; name: string; permissions: string[]; members: number };
export type AegisPerson = {
  userId: string;
  email: string;
  name: string;
  avatarUpdatedAt: Date | null;
  status: "ACTIVE" | "SUSPENDED";
  admin: boolean;
  /** the first account: its full access cannot be taken */
  fixed: boolean;
  groupIds: string[];
};
/** what changed in one person's access to Aegis (names, for the audit) */
export type AegisAccessChange = {
  member: string;
  /** they had none before */
  first: boolean;
  changed: boolean;
  admin: boolean;
  wasAdmin: boolean;
  added: string[];
  removed: string[];
};

/**
 * Who may act in Aegis itself and what they may do (`aegis:*` keys without the prefix), read from the database. Changing
 * it needs permissions:manage and every permission that moves; full access is changed only by who has it.
 */
export interface AegisPermissionsService {
  /** the facts the policy decides with: in one org, or about Aegis as a whole with `null` */
  actor(userId: string, orgId: string | null): Promise<{ admin: boolean; everyOrg: boolean; perms: Set<string> }>;
  /** any access to Aegis, whatever the status of the account */
  hasAccess(userId: string): Promise<boolean>;
  people(userId: string): Promise<AegisPerson[]>;
  /** no admin and no group: the person has no access to Aegis any more */
  setPerson(actorId: string, userId: string, next: { admin: boolean; groupIds: string[] }): Promise<AegisAccessChange>;
  groups(userId: string): Promise<AegisGroupView[]>;
  createGroup(userId: string, i: { name: string; permissions: string[] }): Promise<AegisGroupView>;
  updateGroup(
    userId: string,
    id: string,
    i: { name?: string; permissions?: string[] },
  ): Promise<{ group: AegisGroupView; from: string; added: string[]; removed: string[] }>;
  removeGroup(userId: string, id: string): Promise<{ name: string }>;
  /** what OWNER, ADMIN and MEMBER may do in their company, the same in every one */
  companyRoles(userId: string): Promise<{ role: OrgRole; permissions: string[] }[]>;
  setCompanyRole(userId: string, role: OrgRole, permissions: string[]): Promise<{ added: string[]; removed: string[] }>;
  /** Boot only: seeds the roles that are not there; an edited one stays. */
  ensureCompanyRoles(): Promise<void>;
  /** Boot only: the first account. */
  ensureAdmin(userId: string): Promise<void>;
  /** 409 when nobody else with full access can sign in: this person must not be deleted or suspended */
  assertNotLastAdmin(userId: string): Promise<void>;
  /** in one org, or in Aegis as a whole with `null`; computed on every call, never cached */
  scope(userId: string, orgId: string | null): Promise<ReadonlySet<string>>;
  /** the permissions an org role carries in its company */
  roleKeys(orgRole: "OWNER" | "ADMIN" | "MEMBER"): Promise<string[]>;
}

/** the applications a group opens, with its roles in each */
export type GroupApps = { applicationId: string; roleIds: string[] }[];
export type OrgGroupView = { id: string; name: string; members: number; apps: GroupApps };

/** The access groups of a company. Managing one follows the rules of giving the same roles by hand. */
export interface OrgGroupsService {
  /** every group, or only those `memberId` is in */
  list(userId: string, orgId: string, memberId?: string): Promise<OrgGroupView[]>;
  create(userId: string, orgId: string, i: { name: string; apps: GroupApps; memberIds: string[] }): Promise<OrgGroupView>;
  update(userId: string, orgId: string, id: string, i: { name?: string; apps?: GroupApps }): Promise<{ group: OrgGroupView; from: string }>;
  remove(userId: string, orgId: string, id: string): Promise<{ name: string }>;
  /** Puts a member in the group or takes them out (idempotent); names for the audit. */
  setMember(userId: string, orgId: string, id: string, memberId: string, on: boolean): Promise<{ group: string; member: string }>;
  /** Policy check for the groups an invitation carries. `again`: groups deleted since are left out. */
  checkInvite(userId: string, orgId: string, invitedRole: OrgRole, groupIds: string[], again?: boolean): Promise<void>;
  /** Applies already-approved groups (invitation accept); one deleted since is skipped. */
  joinApproved(orgId: string, memberId: string, groupIds: string[]): Promise<void>;
}

/** Every delegation rule. Pure: facts in, decision out. */
export interface PolicyService {
  createOrg(a: PolicyActor): Decision;
  suspendOrg(a: PolicyActor): Decision;
  deleteOrg(a: PolicyActor): Decision;
  manageEntitlements(a: PolicyActor): Decision;
  manageCatalog(a: PolicyActor): Decision;
  readMembers(a: PolicyActor): Decision;
  readInvitations(a: PolicyActor): Decision;
  updateOrg(a: PolicyActor): Decision;
  /** `inAegis`: the target has access to Aegis, so only an admin may touch them */
  suspendUser(a: PolicyActor, inAegis: boolean): Decision;
  deleteUser(a: PolicyActor, inAegis: boolean): Decision;
  renameUser(a: PolicyActor, inAegis: boolean): Decision;
  resetFactors(a: PolicyActor, inAegis: boolean): Decision;
  resetPassword(a: PolicyActor, inAegis: boolean): Decision;
  inviteMember(a: PolicyActor, grant: OrgRole): Decision;
  changeOrgRole(a: PolicyActor, t: PolicyTarget, next: OrgRole): Decision;
  /** suspend or remove a member */
  disableMember(a: PolicyActor, t: PolicyTarget): Decision;
  /** `changed` = roles added or removed by the operation (the diff, not the final set) */
  assignAppRoles(a: PolicyActor, target: { orgRole: OrgRole }, changed: RoleChange[]): Decision;
  grantPermissions(a: PolicyActor, entitled: boolean): Decision;
  /** giving, taking or changing Aegis permissions: every one involved must be held by the actor */
  giveAegis(a: PolicyActor, keys: string[]): Decision;
  /** seeing and changing who may do what in Aegis */
  manageAegis(a: PolicyActor): Decision;
  /** full access is given, taken and touched only by who has it */
  changeAegisAccess(a: PolicyActor, admin: { was: boolean; next: boolean }): Decision;
  /** Throws 403 and reports the rule to the metrics hook. */
  assert(d: Decision): void;
}
