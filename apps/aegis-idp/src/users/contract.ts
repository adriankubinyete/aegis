import type { Usage } from "../common/attention";
import type { PageQuery, Sort } from "../common/paging";
import type { PrincipalKind, User } from "../database";

export type UserStatus = "ACTIVE" | "SUSPENDED";

/** Global user identities (one identity, many organizations). */
export interface UsersService {
  setAvatar(userId: string, img: { type: string; data: Uint8Array<ArrayBuffer> }): Promise<User>;
  removeAvatar(userId: string): Promise<User>;
  rename(userId: string, name: string): Promise<User>;
  avatar(by: { userId: string } | { key: string }): Promise<{ type: string; data: Uint8Array } | null>;
  /** for `pictureUrl`; null: no picture */
  pictureKey(userId: string): Promise<string | null>;
  create(input: { email: string; name: string; kind?: PrincipalKind }): Promise<User>;
  byId(id: string): Promise<User | null>;
  byEmail(email: string): Promise<User | null>;
  /** id -> email and picture date for a set of users (one query; unknown ids are absent). */
  actorsOf(ids: string[]): Promise<Record<string, { email: string; avatarUpdatedAt: Date | null }>>;
  /** the person used a link that only their inbox had; keeps the first date */
  markEmailVerified(id: string): Promise<void>;
  /** the person signed in, or an application got tokens for them; written at most once an hour */
  markSeen(id: string): Promise<void>;
  /** 404 when missing */
  mustGet(id: string): Promise<User>;
  /** newest first, keyset paged; `q` searches email and name; `orgId` keeps that org's members */
  list(
    page: PageQuery & Sort & { orgId?: string; status?: "ACTIVE" | "SUSPENDED" | "PENDING"; kind?: "HUMAN" | "SERVICE"; usage?: Usage },
  ): Promise<{
    items: (User & {
      /** has a password (or is a service account); false = waits for activation, `PENDING` in the status filter */
      activated: boolean;
      orgs: { id: string; name: string; iconUpdatedAt: Date | null; memberId: string; status: "ACTIVE" | "SUSPENDED" }[];
    })[];
    nextCursor: string | null;
    total: number;
  }>;
  setStatus(id: string, status: UserStatus): Promise<User>;
  /** deletes the account and what hangs from it (password, factors, sessions, memberships, picture). No way back. */
  remove(id: string): Promise<void>;
}
