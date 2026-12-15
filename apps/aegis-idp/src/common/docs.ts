import swagger from "@fastify/swagger";
import scalar from "@scalar/fastify-api-reference";
import type { FastifyInstance } from "fastify";
import { jsonSchemaTransform, jsonSchemaTransformObject } from "fastify-type-provider-zod";
import { z } from "zod";
import { accessTokenClaims, tokenResponse } from "../oidc";
import { VERSION } from "./version";

const ADMIN_INTRO = `
The Management API administers organizations, members, applications, roles, permissions and entitlements. It is what the Aegis console uses.

## Authentication
1. \`POST /admin/session\` with \`{ email, password }\` sets the \`__Host-aegis_sid\` cookie and returns a \`csrfToken\`. **Platform members** (Falevox staff, any role) and every user who enrolled a second factor get a restricted session from the password alone: it must step up at \`/login/stepup\` (passkey, a code from the authenticator app, or a recovery code). A platform member without any factor enrolls the first one there. Every other management route answers \`401 mfa_required\` to a restricted session.
2. Send the cookie on every request, and the CSRF token in the **\`x-csrf-token\`** header on every POST, PUT, PATCH and DELETE (the matching \`__Host-aegis_csrf\` cookie is set when the token is issued).
3. Do not send \`content-type: application/json\` on requests without a body.

## Delegation rules (enforced by one PolicyService)
| Actor | May |
|---|---|
| **Platform OWNER / ADMIN** | manage any organization, entitlements, and the application/role/permission catalog; owner-level power over client orgs. Inside the platform org itself their real role applies. Only a platform OWNER may suspend or recover platform OWNER/ADMIN accounts. |
| **Org OWNER** | full control of their org: members, org roles, app roles, MFA policy. |
| **Org ADMIN** | invite and suspend **MEMBERs** only; assign only roles flagged \`delegable\` of applications the org is entitled to; never touch OWNERs. |
| **Org MEMBER** | read their own org. |

No privilege escalation: role assignment is checked on the difference (added/removed roles). The last active OWNER of an org cannot be demoted, suspended or removed. Other tenants' data answers \`404\`. Platform admins get **no automatic access** inside client applications: tokens depend only on explicit AppAccess.

## Errors
Every non-OAuth error has the same body, \`ErrorResponse\`: \`{ "error": { "code", "message", "details?", "requestId" } }\`. Stack traces are never returned.
`;

const INTEGRATION_INTRO = `
OpenID Connect provider for Falevox applications: **Authorization Code + PKCE (S256)**, implemented with \`jose\`. Discovery: \`/.well-known/openid-configuration\`.

## Token claims (access token, \`typ: at+jwt\`, RS256)
| claim | meaning |
|---|---|
| \`iss\`, \`sub\`, \`aud\`, \`exp\`, \`iat\`, \`jti\` | standard. \`aud\` is the application's \`client_id\`; always verify it |
| \`org_id\`, \`org_slug\`, \`org_role\` | the one active organization and the user's role in it |
| \`roles\`, \`permissions\` | roles and full permission keys (\`<app-slug>:<resource>:<action>\`) of the **audience app only** |
| \`sid\` | Aegis SSO session id |
| \`auth_time\` | when the user last authenticated |
| \`amr\` | \`pwd\` password, \`hwk\` passkey (hardware-bound key), \`user\` user verification, \`fed\` federated login (Google) |
| \`acr\` | \`urn:aegis:acr:password\`, \`urn:aegis:acr:federated\` (single factor) or \`urn:aegis:acr:mfa\` (passkey) |

The ID token carries the same identity/org/amr/acr/auth_time/nonce claims, without roles or permissions.

## authorize behaviour
- \`prompt=login\` forces re-authentication; \`prompt=none\` never shows UI (\`login_required\` / \`interaction_required\`); \`max_age\` forces re-authentication when \`auth_time\` is older; \`acr_values\` containing \`urn:aegis:acr:mfa\` requires a passkey.
- MFA (passkey) is required when the application or the organization sets \`requireMfa\`, or the user belongs to the platform org.
- A bad \`client_id\` or \`redirect_uri\` renders an error page and **never redirects**. Redirect URIs match exactly.

## Error codes
Authorize (returned on the redirect): \`invalid_request\`, \`invalid_scope\`, \`unsupported_response_type\`, \`access_denied\`, \`login_required\`, \`interaction_required\`.
Token (RFC 6749 §5.2, \`Cache-Control: no-store\`): \`invalid_request\`, \`invalid_client\` (401), \`invalid_grant\` (bad/expired/replayed code, bad PKCE, refresh-token reuse, access revoked), \`unsupported_grant_type\`. UserInfo: \`invalid_token\` (401).

## NOT supported
Implicit and hybrid flows, \`response_mode\` other than \`query\`, \`plain\` PKCE, \`prompt=consent|select_account\`, request objects (\`request\`, \`request_uri\`), dynamic client registration, introspection and revocation endpoints, \`client_secret_jwt\`/\`private_key_jwt\`, client-credentials/device/password grants, front/back-channel logout, \`at_hash\`/\`c_hash\`, claims parameter, pairwise subjects, encrypted tokens, algorithms other than RS256, SCIM. Unknown scopes are ignored; \`email_verified\` mirrors Aegis verification.

## First-party account APIs
\`/auth/*\`, \`/me/*\`, \`/recovery/*\`, \`/invitations/*\` serve the Aegis login pages and console (passkeys, recovery, invitations). They are not for third-party applications.
`;

const ADMIN_TAGS = [
  {
    name: "Session",
    description: "Create, inspect and end a management session (cookie + CSRF token). Platform members must use a passkey.",
  },
  { name: "Organizations", description: "Client organizations (and the single PLATFORM org). Suspension, MFA policy." },
  { name: "Members", description: "Memberships, organization roles, per-application access, suspension, invitations." },
  { name: "Users", description: "Global user identities (one identity, many organizations). Global suspension." },
  { name: "Applications", description: "OIDC clients: redirect URIs, client secret, MFA policy. The slug is immutable." },
  { name: "Permissions", description: "`<app-slug>:<resource>:<action>` keys. Aegis stores them; applications interpret them." },
  { name: "Roles", description: "Per-application roles with a permission set and a `delegable` flag." },
  { name: "Entitlements", description: "Which organizations may use which applications." },
  { name: "Audit", description: "Business event log (separate from application logs)." },
  { name: "Observability", description: "Readiness with error details, for the console (the public `/readyz` hides them)." },
  { name: "Signing keys", description: "RS256 signing key rotation." },
];
const INTEGRATION_TAGS = [
  { name: "OIDC", description: "Discovery, JWKS, authorize, token, userinfo, logout." },
  {
    name: "Authentication",
    description: "First-party login, passkey, Google, password reset and verification endpoints used by the Aegis UI.",
  },
  { name: "Account security", description: "First-party self-service: passkeys, recovery codes, sessions." },
  { name: "Recovery", description: "Account recovery and enrollment flows." },
  { name: "Invitations", description: "Redeeming invitations." },
];

/** One OpenAPI spec, served as two filtered documents split by path prefix. Exposed so tests can assert the split. */
export function docSpecs(app: FastifyInstance) {
  const full = app.swagger() as { paths: Record<string, unknown>; info: Record<string, unknown>; tags?: unknown[] };
  const slice = (admin: boolean, title: string, description: string, tags: { name: string }[]) => ({
    ...full,
    info: { ...full.info, title, description },
    tags,
    paths: Object.fromEntries(Object.entries(full.paths).filter(([p]) => p.startsWith("/admin") === admin)),
  });
  return {
    admin: slice(true, "Aegis Management API", ADMIN_INTRO, ADMIN_TAGS),
    integration: slice(false, "Aegis Integration API", INTEGRATION_INTRO, INTEGRATION_TAGS),
    full,
  };
}

export async function registerDocs(app: FastifyInstance) {
  // Scalar needs inline scripts/styles: relax CSP on /docs only.
  app.addHook("onRoute", (o) => {
    if (o.url.startsWith("/docs")) o.config = { ...(o.config as object), helmet: { contentSecurityPolicy: false } } as typeof o.config;
  });
  await app.register(swagger, {
    openapi: {
      openapi: "3.0.3",
      info: { title: "Aegis", version: VERSION },
      tags: [...ADMIN_TAGS, ...INTEGRATION_TAGS],
      components: {
        schemas: {
          AccessTokenClaims: z.toJSONSchema(accessTokenClaims, { target: "draft-7" }) as never,
          TokenResponse: z.toJSONSchema(tokenResponse, { target: "draft-7" }) as never,
        },
        securitySchemes: {
          cookieAuth: {
            type: "apiKey",
            in: "cookie",
            name: "__Host-aegis_sid",
            description: "Session cookie set by `POST /admin/session` or the Aegis login page.",
          },
          csrfHeader: {
            type: "apiKey",
            in: "header",
            name: "x-csrf-token",
            description: "CSRF token, required on POST/PUT/PATCH/DELETE. Returned by `POST /admin/session` and `GET /admin/session`.",
          },
        },
      },
    },
    transform: jsonSchemaTransform,
    transformObject: jsonSchemaTransformObject,
  });
  await app.register(scalar, {
    routePrefix: "/docs/admin",
    configuration: { title: "Aegis Management API", content: () => docSpecs(app).admin },
  });
  await app.register(scalar, {
    routePrefix: "/docs",
    configuration: { title: "Aegis Integration API", content: () => docSpecs(app).integration },
  });
}
