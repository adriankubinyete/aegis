import type { OrgRole, PolicyActor } from "../authorization";
import type { PageQuery, Sort } from "../common/paging";
import type { Organization, OrgMember } from "../database";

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
  orgRole: OrgRole;
  requireMfa: boolean;
  platform: boolean;
};

export type MembershipRow = {
  memberId: string;
  orgId: string;
  orgSlug: string;
  orgName: string;
  orgIconUpdatedAt: Date | null;
  platform: boolean;
  orgRole: OrgRole;
  status: string;
  orgStatus: OrgStatus;
  since: Date;
};

/** Organizations, memberships and entitlements (org <-> application). */
export interface OrganizationsService {
  /** Boot only: entitles every org to the app (the system app). */
  entitleAll(applicationId: string): Promise<void>;
  /** the org icon: same rule as updating the org (its OWNER, or platform staff) */
  setIcon(userId: string, orgId: string, img: { type: string; data: Uint8Array<ArrayBuffer> }): Promise<Organization>;
  /** sets the icon only when the org has none, with no actor (boot: the platform org gets the Aegis logo) */
  ensureIcon(orgId: string, data: Buffer): Promise<void>;
  removeIcon(userId: string, orgId: string): Promise<Organization>;
  icon(orgId: string): Promise<{ type: string; data: Uint8Array } | null>;
  /** Actor relative to one org. */
  facts(userId: string, org: { id: string; kind: string }): Promise<PolicyActor>;
  actorFacts(userId: string, orgId: string): Promise<PolicyActor>;
  /** Facts for platform-wide actions (no target org). */
  platformFacts(userId: string): Promise<PolicyActor>;
  isStaff(userId: string): Promise<boolean>;
  /** Any active role in the PLATFORM org (MEMBER included). */
  isPlatformMember(userId: string): Promise<boolean>;
  /** Platform member, or active member of an org with `requireMfa`. */
  needsSecondFactor(userId: string): Promise<boolean>;
  /** Staff or active member, else 404 (don't reveal other tenants). */
  assertCanRead(userId: string, orgId: string): Promise<PolicyActor>;
  create(userId: string, i: { slug: string; name: string }): Promise<Organization>;
  /** Seed-only: the single PLATFORM org. */
  ensurePlatform(i: { slug: string; name: string }): Promise<Organization>;
  getById(id: string): Promise<Organization | null>;
  mustGet(id: string): Promise<Organization>;
  /** staff: every org; others: their active memberships. By slug, keyset paged; `q` searches slug and name. */
  list(
    userId: string,
    page: PageQuery & Sort & { status?: "ACTIVE" | "SUSPENDED"; kind?: "PLATFORM" | "CLIENT"; managedBy?: string },
  ): Promise<{ items: Organization[]; nextCursor: string | null; total: number }>;
  update(userId: string, orgId: string, data: { name?: string; requireMfa?: boolean }): Promise<Organization>;
  setStatus(userId: string, orgId: string, status: OrgStatus): Promise<Organization>;
  /** giving, taking or touching an org role needs every power it carries (403 otherwise) */
  assertGivesRoles(f: PolicyActor, roles: OrgRole[]): Promise<void>;
  /** deletes a client org and what hangs from it (members, invitations, entitlements, access); never the platform org */
  remove(userId: string, orgId: string): Promise<{ slug: string; name: string }>;
  /**
   * by join date, keyset paged; `q` searches email and name. Filters: `custom` (direct grants), `orgRole`, `status`,
   * `appId` (has access to that app), `attention` (active people with no second factor or no app; needs members:manage).
   */
  listMembers(
    userId: string,
    orgId: string,
    page: PageQuery & {
      custom?: boolean;
      orgRole?: OrgRole;
      status?: "ACTIVE" | "SUSPENDED";
      appId?: string;
      attention?: "no_factor" | "no_app";
    },
  ): Promise<{ items: (MemberView & { customAccess: boolean })[]; nextCursor: string | null; total: number }>;
  /** Serialized per org (last-owner protection). */
  changeRole(userId: string, orgId: string, memberId: string, next: OrgRole): Promise<MemberView>;
  /** suspend / unsuspend or delete (`"REMOVED"`). The caller revokes tokens afterwards. */
  disableMember(userId: string, orgId: string, memberId: string, action: "SUSPENDED" | "ACTIVE" | "REMOVED"): Promise<MemberView>;
  /** Used by invitations and seeding after the policy was checked. */
  addMember(orgId: string, userId: string, orgRole: OrgRole, byAppId?: string | null): Promise<OrgMember>;
  /** 409 when an organization has no other active OWNER: deleting this person would leave it with nobody in charge */
  assertNotOnlyOwner(userId: string): Promise<void>;
  /** After an account is deleted: its cached platform role must not back anything, such as an invitation it made. */
  forgetPerson(userId: string): Promise<void>;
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
    { id: string; slug: string; name: string; iconUrl: string | null; provisioning: boolean; managed: boolean; suspendedByApp: boolean }[]
  >;
  /** Lets the app manage this org through /v1, or stops it. 404 without the entitlement; 409 for the platform org or an app with provisioning off. */
  setManaged(userId: string, orgId: string, applicationId: string, managed: boolean): Promise<void>;
  entitled(orgId: string, applicationId: string): Promise<boolean>;
  setEntitlement(userId: string, orgId: string, applicationId: string, on: boolean): Promise<void>;
}
