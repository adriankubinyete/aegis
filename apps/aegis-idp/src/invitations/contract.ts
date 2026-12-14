import type { OrgRole } from "../authorization";
import type { Invitation } from "../database";

/** Invitations: created by org admins, redeemed once with a token. */
export interface InvitationsService {
  create(
    actorId: string,
    orgId: string,
    i: { email: string; orgRole: OrgRole; roleIds: string[] },
  ): Promise<{ inv: Invitation; token: string }>;
  list(actorId: string, orgId: string): Promise<Invitation[]>;
  /** `sessionUserId`: the signed-in user, required when the invited email already has an account. */
  accept(
    token: string,
    body: { name?: string; password?: string },
    sessionUserId: string | null,
  ): Promise<{ orgId: string; userId: string; inviteId: string }>;
  mustGet(id: string): Promise<Invitation>;
}
