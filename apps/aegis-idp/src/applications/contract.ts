import type { PageQuery, Sort } from "../common/paging";
import type { Application } from "../database";

export type NewApplication = {
  slug: string;
  name: string;
  confidential: boolean;
  redirectUris: string[];
  postLogoutRedirectUris: string[];
  requireMfa: boolean;
};
export type ApplicationChanges = {
  name?: string;
  redirectUris?: string[];
  postLogoutRedirectUris?: string[];
  requireMfa?: boolean;
  provisioning?: boolean;
  brandColor?: string | null;
  googleLogin?: boolean;
};

/** OIDC clients. The slug is immutable; secrets are stored hashed and returned once. */
export interface ApplicationsService {
  create(i: NewApplication): Promise<{ app: Application; clientSecret: string | null }>;
  getById(id: string): Promise<Application | null>;
  mustGet(id: string): Promise<Application>;
  getByClientId(clientId: string): Promise<Application | null>;
  /** by slug, keyset paged; `q` searches slug, name and client id; `orgId` keeps the apps entitled to that org */
  list(
    page: PageQuery & Sort & { orgId?: string; status?: "ACTIVE" | "SUSPENDED" },
  ): Promise<{ items: Application[]; nextCursor: string | null; total: number }>;
  /** 409: provisioning needs a client secret, and is never for the system app */
  update(id: string, data: ApplicationChanges): Promise<Application>;
  rotateSecret(id: string): Promise<{ app: Application; clientSecret: string }>;
  /** Suspends (no sign-in, no token) or reactivates the app. 409 for the system app. */
  setStatus(id: string, status: "ACTIVE" | "SUSPENDED"): Promise<Application>;
  /** Deletes the app with its roles, permissions and icon. 409 for the system app or while an org is entitled to it. */
  remove(id: string): Promise<Application>;
  /** Boot only: the system app (created once, flagged system). */
  ensureSystem(i: { slug: string; name: string }): Promise<Application>;
  /** stores the icon (the type comes from the bytes: PNG, JPEG or WebP); throws 400 for anything else or over the size */
  setIcon(id: string, data: Buffer): Promise<Application>;
  /** sets the picture only when the app has none (boot: the Aegis app gets the Aegis logo; a later upload stays) */
  ensureIcon(id: string, data: Buffer): Promise<void>;
  removeIcon(id: string): Promise<Application>;
  /** the public icon of a client, or null */
  iconByClientId(clientId: string): Promise<{ type: string; data: Uint8Array } | null>;
  /** constant-time compare of the secret hash */
  checkSecret(app: Pick<Application, "clientSecretHash">, presented: string | undefined): boolean;
}
