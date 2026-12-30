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
1. \`POST /admin/session\` with \`{ email, password }\` sets the \`__Host-aegis_sid\` cookie and returns a \`csrfToken\`. Every user who enrolled a second factor, and every member of an organization with \`requireMfa\`, gets a restricted session from the password alone: it must step up at \`/login/stepup\` (passkey, a code from the authenticator app, or a recovery code). Someone with no factor enrolls the first one there. Every other management route answers \`401 mfa_required\` to a restricted session.
2. Send the cookie on every request, and the CSRF token in the **\`x-csrf-token\`** header on every POST, PUT, PATCH and DELETE (the matching \`__Host-aegis_csrf\` cookie is set when the token is issued).
3. Do not send \`content-type: application/json\` on requests without a body.

## Delegation rules (enforced by one PolicyService)
| Actor | May |
|---|---|
| **Full access to Aegis** | everything, in every organization. Only they give or take full access, and only they suspend, delete or recover an account that has access to Aegis. |
| **In an access group of Aegis** | what their groups allow (the sum), in Aegis and in every organization. With \`permissions:manage\`, they give only permissions they hold. |
| **Org OWNER** | full control of their org: members, org roles, app roles, access groups, MFA policy. |
| **Org ADMIN** | invite and suspend **MEMBERs** only; assign only roles flagged \`delegable\` of applications the org is entitled to; never touch OWNERs. The same limits apply to the access groups they manage. |
| **Org MEMBER** | read their own org. |

No privilege escalation: role assignment is checked on the difference (added/removed roles). The last active OWNER of an org cannot be demoted, suspended or removed. Other tenants' data answers \`404\`. What an org role allows is data, edited on the Aegis screen; the table shows the start. Access to Aegis gives **no access** to the applications: tokens depend only on the access given in the organization, to the person or through its access groups.

## Errors
Every non-OAuth error has the same body, \`ErrorResponse\`: \`{ "error": { "code", "message", "details?", "requestId" } }\`. Stack traces are never returned.
`;

const INTEGRATION_INTRO = `
OpenID Connect provider for your applications: **Authorization Code + PKCE (S256)**, implemented with \`jose\`. Discovery: \`/.well-known/openid-configuration\`.

## Token claims (access token, \`typ: at+jwt\`, RS256)
| claim | meaning |
|---|---|
| \`iss\`, \`sub\`, \`aud\`, \`exp\`, \`iat\`, \`jti\` | standard. \`aud\` is the application's \`client_id\`; always verify it |
| \`org_id\`, \`org_slug\`, \`org_role\` | the one active organization and the user's role in it |
| \`roles\`, \`permissions\` | roles and full permission keys (\`<app-slug>:<resource>:<action>\`) of the **audience app only** |
| \`sid\` | Aegis SSO session id |
| \`auth_time\` | when the user last authenticated |
| \`amr\` | \`pwd\` password, \`fed\` Google, \`otp\` authenticator app, \`rec\` recovery code, \`hwk\` and \`user\` passkey |
| \`acr\` | \`urn:aegis:acr:password\` (one factor: password or Google), \`urn:aegis:acr:mfa\` (plus a code) or \`urn:aegis:acr:phr\` (passkey) |

The ID token carries the same identity/org/amr/acr/auth_time/nonce claims, without roles or permissions.

## authorize behaviour
- \`prompt=login\` forces re-authentication; \`prompt=none\` never shows UI (\`login_required\` / \`interaction_required\`); \`max_age\` (seconds) forces re-authentication when \`auth_time\` is older. Both travel through the browser: check \`auth_time\` in the ID token; \`acr_values\` containing \`urn:aegis:acr:mfa\` requires a passkey.
- MFA (passkey) is required when the application or the organization sets \`requireMfa\`, or the user has enrolled a factor.
- A bad \`client_id\` or \`redirect_uri\` renders an error page and **never redirects**. Redirect URIs match exactly.

## Error codes
Authorize (returned on the redirect): \`invalid_request\`, \`invalid_scope\`, \`unsupported_response_type\`, \`access_denied\`, \`login_required\`, \`interaction_required\`.
Token (RFC 6749 §5.2, \`Cache-Control: no-store\`): \`invalid_request\`, \`invalid_client\` (401), \`invalid_grant\` (bad/expired/replayed code, bad PKCE, refresh-token reuse, access revoked), \`unsupported_grant_type\`. UserInfo: \`invalid_token\` (401).

## NOT supported
Implicit and hybrid flows, \`response_mode\` other than \`query\`, \`plain\` PKCE, \`prompt=consent|select_account\`, request objects (\`request\`, \`request_uri\`), dynamic client registration, introspection and revocation endpoints, \`client_secret_jwt\`/\`private_key_jwt\`, device/password grants, front/back-channel logout, \`at_hash\`/\`c_hash\`, claims parameter, pairwise subjects, encrypted tokens, algorithms other than RS256, SCIM. Unknown scopes are ignored; \`email_verified\` mirrors Aegis verification.

## Provisioning (\`/v1\`)
A confidential application with management switched on gets its own token with \`grant_type=client_credentials\` and manages organizations and people from its server.
- **Boundary:** only organizations it created or that were handed to it, and only its own roles. Anything else is \`404\` or \`422\`.
- **People:** a new email gets an account that waits for activation; someone who already has an account is invited and must accept. The application never sets or resets a password.
- **Suspending** an organization or a person affects your application only.
- **\`Aegis-On-Behalf-Of: <user id>\`** on a write names the person who asked, for the audit. The person must have access to your application. Aegis records what your application says; it cannot prove it.
- Repeating a create call is safe.

## First-party account APIs
\`/auth/*\`, \`/me/*\`, \`/recovery/*\`, \`/invitations/*\` serve the Aegis login pages and console (passkeys, recovery, invitations). They are not for third-party applications.
`;

const ADMIN_TAGS = [
  {
    name: "Session",
    description: "Create, inspect and end a management session (cookie + CSRF token). People who enrolled a second factor confirm with it.",
  },
  {
    name: "Aegis access",
    description: "Who may act in Aegis itself: full access, access groups, and what each role may do in its company.",
  },
  { name: "Organizations", description: "The companies. Suspension, MFA policy." },
  {
    name: "Access groups",
    description: "Groups of a company (Suporte, Comercial): each opens applications, with roles, for the people in it.",
  },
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
  { name: "Settings", description: "Email, sign-in page links and the feedback webhook, set in the console over the env." },
  { name: "Invitations", description: "Redeeming invitations." },
  {
    name: "Provisioning",
    description: "Your application's server creates organizations and adds, changes and removes their people (`/v1`, application token).",
  },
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

/** `pages`: also serve /docs and /docs/admin. Off in production: they need a loose CSP, on the origin that holds the sessions. */
export async function registerDocs(app: FastifyInstance, pages: boolean) {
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
          appToken: {
            type: "http",
            scheme: "bearer",
            description: "The application's own token: `POST /token` with `grant_type=client_credentials`. Only for `/v1`.",
          },
        },
      },
    },
    transform: jsonSchemaTransform,
    transformObject: jsonSchemaTransformObject,
  });
  if (!pages) return;
  await app.register(scalar, {
    routePrefix: "/docs/admin",
    configuration: { title: "Aegis Management API", content: () => docSpecs(app).admin },
  });
  await app.register(scalar, {
    routePrefix: "/docs",
    configuration: { title: "Aegis Integration API", content: () => docSpecs(app).integration },
  });
}
