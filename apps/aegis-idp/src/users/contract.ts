import type { PrincipalKind, User } from "../database";

export type UserStatus = "ACTIVE" | "SUSPENDED";

/** Global user identities (one identity, many organizations). */
export interface UsersService {
  create(input: { email: string; name: string; kind?: PrincipalKind }): Promise<User>;
  byId(id: string): Promise<User | null>;
  byEmail(email: string): Promise<User | null>;
  /** 404 when missing */
  mustGet(id: string): Promise<User>;
  list(limit: number): Promise<User[]>;
  setStatus(id: string, status: UserStatus): Promise<User>;
}
