import type { OrgRole, PolicyActor } from "../authorization";
import type { PageQuery, Sort } from "../common/paging";
import type { AppKind, Organization, OrgMember } from "../database";

export type OrgStatus = "ACTIVE" | "SUSPENDED";
export type MemberView = {
  id: string;
  orgId: string;
  userId: string;
  email: string;
  name: string;
  avatarUpdatedAt: Date | null;
  orgRole: OrgRole;
  status: OrgStatus;
};
/** An org the user can sign in to: ACTIVE member of an ACTIVE org. */
export type Membership = {
  memberId: string;
  orgId: string;
  orgSlug: string;
  orgName: string;
  orgIconUpdatedAt: Date | null;
  orgRole: OrgRole;
  requireMfa: boolean;
};

export type MembershipRow = {
  memberId: string;
  orgId: string;
  orgSlug: string;
  orgName: string;
  orgIconUpdatedAt: Date | null;
  orgRole: OrgRole;
  status: string;
  orgStatus: OrgStatus;
  since: Date;
};

/** Organizations, memberships and entitlements (org <-> application). */
export interface OrganizationsService {
  /** the org icon: same rule as updating the org (orgs:update) */
  setIcon(userId: string, orgId: string, img: { type: string; data: Uint8Array<ArrayBuffer> }): Promise<Organization>;
  removeIcon(userId: string, orgId: string): Promise<Organization>;
  icon(orgId: string): Promise<{ type: string; data: Uint8Array } | null>;
  /** Actor relative to one org. */
  actorFacts(userId: string, orgId: string): Promise<PolicyActor>;
  /** Facts about Aegis as a whole (no target org). */
  platformFacts(userId: string): Promise<PolicyActor>;
  /** Is an active member of an org with `requireMfa`. */
  needsSecondFactor(userId: string): Promise<boolean>;
  /** Who sees every org through Aegis, or an active member, else 404 (don't reveal other tenants). */
  assertCanRead(userId: string, orgId: string): Promise<PolicyActor>;
  create(userId: string, i: { slug: string; name: string }): Promise<Organization>;
  getById(id: string): Promise<Organization | null>;
  mustGet(id: string): Promise<Organization>;
  /** who holds a permission about organizations in Aegis: every org; others: their active memberships. By slug, keyset paged; `q` searches slug and name. */
  list(
    userId: string,
    page: PageQuery & Sort & { status?: "ACTIVE" | "SUSPENDED"; managedBy?: string },
  ): Promise<{ items: Organization[]; nextCursor: string | null; total: number }>;
  update(userId: string, orgId: string, data: { name?: string; requireMfa?: boolean }): Promise<Organization>;
  setStatus(userId: string, orgId: string, status: OrgStatus): Promise<Organization>;
  /** giving, taking or touching an org role needs every power it carries (403 otherwise) */
  assertGivesRoles(f: PolicyActor, roles: OrgRole[]): Promise<void>;
  /** deletes an org and what hangs from it (members, groups, invitations, entitlements, access) */
  remove(userId: string, orgId: string): Promise<{ slug: string; name: string }>;
  /**
   * by join date, keyset paged; `q` searches email and name. Filters: `custom` (direct grants), `orgRole`, `status`,
   * `appId` (has access to that app, directly or by a group), `groupId` (in that access group), `attention` (active people with no second factor or no app; needs members:manage).
   */
  listMembers(
    userId: string,
    orgId: string,
    page: PageQuery & {
      custom?: boolean;
      orgRole?: OrgRole;
      status?: "ACTIVE" | "SUSPENDED";
      appId?: string;
      groupId?: string;
      attention?: "no_factor" | "no_app";
    },
  ): Promise<{ items: (MemberView & { customAccess: boolean; groupIds: string[] })[]; nextCursor: string | null; total: number }>;
  /** Serialized per org (last-owner protection). */
  changeRole(userId: string, orgId: string, memberId: string, next: OrgRole): Promise<MemberView>;
  /** suspend / unsuspend or delete (`"REMOVED"`). The caller revokes tokens afterwards. */
  disableMember(userId: string, orgId: string, memberId: string, action: "SUSPENDED" | "ACTIVE" | "REMOVED"): Promise<MemberView>;
  /** Used by invitations and seeding after the policy was checked. */
  addMember(orgId: string, userId: string, orgRole: OrgRole, byAppId?: string | null): Promise<OrgMember>;
  /** 409 when an organization has no other active OWNER: deleting this person would leave it with nobody in charge */
  assertNotOnlyOwner(userId: string): Promise<void>;
  getMember(orgId: string, userId: string): Promise<OrgMember | null>;
  getMemberById(orgId: string, memberId: string): Promise<OrgMember>;
  activeMemberships(userId: string): Promise<Membership[]>;
  /** Every membership of the user, any status (the console's user page). */
  membershipsOf(userId: string): Promise<MembershipRow[]>;
  /** the org's apps with what a member needs to show them (name, slug, icon); readable by any member */
  listEntitlements(
    userId: string,
    orgId: string,
  ): Promise<
    {
      id: string;
      slug: string;
      name: string;
      kind: AppKind;
      iconUrl: string | null;
      provisioning: boolean;
      managed: boolean;
      everyone: boolean;
      suspendedByApp: boolean;
    }[]
  >;
  /** Lets the app manage this org through /v1, or stops it. 404 without the entitlement; 409 for an app with provisioning off, or open to everyone. */
  setManaged(userId: string, orgId: string, applicationId: string, managed: boolean): Promise<void>;
  /** Every member of the org enters the app, or only who was chosen (whoever was in keeps the access). 404 without the
   *  entitlement; 409 for a CONTROLLED app and for one that manages the org. */
  setEveryone(userId: string, orgId: string, applicationId: string, everyone: boolean): Promise<void>;
  entitled(orgId: string, applicationId: string): Promise<boolean>;
  setEntitlement(userId: string, orgId: string, applicationId: string, on: boolean): Promise<void>;
}
