import type { OrgRole } from "../authorization";
import type { PageQuery } from "../common/paging";
import type { Invitation } from "../database";

export type InviteState = "pending" | "accepted" | "expired" | "canceled";
export type InviteLink = { id: string; token: string };

/** Invitations: created by org admins, redeemed once with a token. */
export interface InvitationsService {
  create(
    actorId: string,
    orgId: string,
    i: { email: string; orgRole: OrgRole; roleIds: string[]; groupIds: string[] },
  ): Promise<{ inv: Invitation; link: InviteLink; orgName: string }>;
  /** One more link for an invitation that still stands (also revives an expired one). The actor needs what inviting needs. */
  newLink(actorId: string, orgId: string, id: string): Promise<{ inv: Invitation; link: InviteLink; orgName: string }>;
  /** The same two for an application, on invitations it made itself (404 for any other). */
  newLinkForApp(appId: string, orgId: string, id: string): Promise<{ inv: Invitation; link: InviteLink; orgName: string }>;
  cancelForApp(appId: string, orgId: string, id: string): Promise<Invitation>;
  /** The link went out by email and nobody else saw it: using it proves the address. */
  markEmailed(linkId: string): Promise<void>;
  /** Withdraws it: none of its links work any more. 409 once accepted. */
  cancel(actorId: string, orgId: string, id: string): Promise<Invitation>;
  /** Withdraws every open invitation to this address (its account is being deleted: one of them would make it again). */
  cancelAllTo(email: string): Promise<void>;
  /**
   * Every organization's invitations (the route guards it), newest first, keyset paged, with the
   * org's name. `state`: pending (not accepted, not expired), accepted, expired or canceled.
   */
  listAll(page: PageQuery & { orgId?: string; state?: InviteState }): Promise<{
    items: (Invitation & { orgName: string })[];
    nextCursor: string | null;
    total: number;
  }>;
  /** newest first, keyset paged; `q` searches the email */
  list(
    actorId: string,
    orgId: string,
    page: PageQuery & { state?: InviteState },
  ): Promise<{ items: Invitation[]; nextCursor: string | null; total: number }>;
  /** `sessionUserId`: the signed-in user, required when the invited email already has an account. */
  accept(
    token: string,
    body: { name?: string; password?: string },
    sessionUserId: string | null,
  ): Promise<{ orgId: string; userId: string; inviteId: string }>;
  mustGet(id: string): Promise<Invitation>;
  /** What the invite page shows. 410 when the token is unknown, used, expired or the org is suspended. */
  preview(
    token: string,
    sessionUserId: string | null,
  ): Promise<{
    orgName: string;
    /** `data:` URL */
    orgIcon: string | null;
    email: string;
    orgRole: OrgRole;
    hasAccount: boolean;
    needsActivation: boolean;
    signedInAs: string | null;
    /** an application sent it */
    fromApp: boolean;
  }>;
}
