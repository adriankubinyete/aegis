import type { Application } from "../database";

export type NewApplication = {
  slug: string;
  name: string;
  confidential: boolean;
  redirectUris: string[];
  postLogoutRedirectUris: string[];
  requireMfa: boolean;
};
export type ApplicationChanges = { name?: string; redirectUris?: string[]; postLogoutRedirectUris?: string[]; requireMfa?: boolean };

/** OIDC clients. The slug is immutable; secrets are stored hashed and returned once. */
export interface ApplicationsService {
  create(i: NewApplication): Promise<{ app: Application; clientSecret: string | null }>;
  getById(id: string): Promise<Application | null>;
  mustGet(id: string): Promise<Application>;
  getByClientId(clientId: string): Promise<Application | null>;
  list(): Promise<Application[]>;
  update(id: string, data: ApplicationChanges): Promise<Application>;
  rotateSecret(id: string): Promise<{ app: Application; clientSecret: string }>;
  /** constant-time compare of the secret hash */
  checkSecret(app: Pick<Application, "clientSecretHash">, presented: string | undefined): boolean;
}
