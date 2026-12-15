import type { OrgRole } from "../authorization";
import type { PageQuery } from "../common/paging";
import type { Invitation } from "../database";

/** Invitations: created by org admins, redeemed once with a token. */
export interface InvitationsService {
  create(
    actorId: string,
    orgId: string,
    i: { email: string; orgRole: OrgRole; roleIds: string[] },
  ): Promise<{ inv: Invitation; token: string; orgName: string }>;
  /**
   * Every organization's invitations (platform staff only: the route guards it), newest first, keyset paged, with the
   * org's name. `state`: pending (not accepted, not expired), accepted or expired.
   */
  listAll(page: PageQuery & { orgId?: string; state?: "pending" | "accepted" | "expired" }): Promise<{
    items: (Invitation & { orgName: string })[];
    nextCursor: string | null;
    total: number;
  }>;
  /** newest first, keyset paged; `q` searches the email */
  list(
    actorId: string,
    orgId: string,
    page: PageQuery & { state?: "pending" | "accepted" | "expired" },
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
  ): Promise<{ orgName: string; email: string; orgRole: OrgRole; hasAccount: boolean; signedInAs: string | null }>;
}
