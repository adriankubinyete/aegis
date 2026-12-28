// Written by hand so that the published package does not carry the types of the whole API.
// `contract-check.ts` fails the typecheck when they differ from `@aegis/contracts`.

export type AccessTokenClaims = {
  iss: string;
  sub: string;
  /** the application's client_id */
  aud: string;
  exp: number;
  iat: number;
  jti: string;
  sid: string;
  client_id: string;
  scope: string;
  auth_time: number;
  org_id: string;
  org_slug: string;
  org_role: "OWNER" | "ADMIN" | "MEMBER";
  roles: string[];
  /** <app-slug>:<resource>:<action>, only of your application */
  permissions: string[];
  amr: string[];
  acr: "urn:aegis:acr:password" | "urn:aegis:acr:mfa" | "urn:aegis:acr:phr";
};

export type TokenResponse = {
  access_token: string;
  token_type: "Bearer";
  expires_in: number;
  scope: string;
  id_token?: string;
  refresh_token?: string;
};
