import type { PageQuery, Sort } from "../common/paging";
import type { AppKind, Application } from "../database";

export type NewApplication = {
  slug: string;
  name: string;
  /** CONTROLLED when left out */
  kind?: AppKind;
  confidential: boolean;
  redirectUris: string[];
  postLogoutRedirectUris: string[];
  requireMfa: boolean;
};
export type ApplicationChanges = {
  name?: string;
  kind?: AppKind;
  redirectUris?: string[];
  postLogoutRedirectUris?: string[];
  backchannelLogoutUri?: string | null;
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
  /** 409: provisioning needs a client secret. Back to CONTROLLED, "every member enters" becomes access given to each one. */
  update(id: string, data: ApplicationChanges): Promise<Application>;
  rotateSecret(id: string): Promise<{ app: Application; clientSecret: string }>;
  /** Suspends (no sign-in, no token) or reactivates the app. */
  setStatus(id: string, status: "ACTIVE" | "SUSPENDED"): Promise<Application>;
  /** Deletes the app with its roles, permissions and icon, and takes it from every org that had it (`orgs`: how many). */
  remove(id: string): Promise<Application & { orgs: number }>;
  /** stores the icon (the type comes from the bytes: PNG, JPEG or WebP); throws 400 for anything else or over the size */
  setIcon(id: string, data: Buffer): Promise<Application>;
  removeIcon(id: string): Promise<Application>;
  /** the public icon of a client, or null */
  iconByClientId(clientId: string): Promise<{ type: string; data: Uint8Array } | null>;
  /** constant-time compare of the secret hash */
  checkSecret(app: Pick<Application, "clientSecretHash">, presented: string | undefined): boolean;
}
