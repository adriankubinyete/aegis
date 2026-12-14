import type { OrgRole, PolicyActor } from "../authorization";
import type { Organization, OrgMember } from "../database";

export type OrgStatus = "ACTIVE" | "SUSPENDED";
export type MemberView = { id: string; orgId: string; userId: string; email: string; name: string; orgRole: OrgRole; status: OrgStatus };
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

/** Organizations, memberships and entitlements (org <-> application). */
export interface OrganizationsService {
  /** Actor relative to one org. */
  facts(userId: string, org: { id: string; kind: string }): Promise<PolicyActor>;
  actorFacts(userId: string, orgId: string): Promise<PolicyActor>;
  /** Facts for platform-wide actions (no target org). */
  platformFacts(userId: string): Promise<PolicyActor>;
  isStaff(userId: string): Promise<boolean>;
  /** Any active role in the PLATFORM org (MEMBER included). */
  isPlatformMember(userId: string): Promise<boolean>;
  /** Staff or active member, else 404 (don't reveal other tenants). */
  assertCanRead(userId: string, orgId: string): Promise<PolicyActor>;
  create(userId: string, i: { slug: string; name: string }): Promise<Organization>;
  /** Seed-only: the single PLATFORM org. */
  ensurePlatform(i: { slug: string; name: string }): Promise<Organization>;
  getById(id: string): Promise<Organization | null>;
  mustGet(id: string): Promise<Organization>;
  list(userId: string): Promise<Organization[]>;
  update(userId: string, orgId: string, data: { name?: string; requireMfa?: boolean }): Promise<Organization>;
  setStatus(userId: string, orgId: string, status: OrgStatus): Promise<Organization>;
  listMembers(userId: string, orgId: string): Promise<MemberView[]>;
  /** Serialized per org (last-owner protection). */
  changeRole(userId: string, orgId: string, memberId: string, next: OrgRole): Promise<MemberView>;
  /** suspend / unsuspend or delete (`"REMOVED"`). The caller revokes tokens afterwards. */
  disableMember(userId: string, orgId: string, memberId: string, action: "SUSPENDED" | "ACTIVE" | "REMOVED"): Promise<MemberView>;
  /** Used by invitations and seeding after the policy was checked. */
  addMember(orgId: string, userId: string, orgRole: OrgRole): Promise<OrgMember>;
  getMember(orgId: string, userId: string): Promise<OrgMember | null>;
  getMemberById(orgId: string, memberId: string): Promise<OrgMember>;
  activeMemberships(userId: string): Promise<Membership[]>;
  listEntitlements(userId: string, orgId: string): Promise<string[]>;
  entitled(orgId: string, applicationId: string): Promise<boolean>;
  setEntitlement(userId: string, orgId: string, applicationId: string, on: boolean): Promise<void>;
}
