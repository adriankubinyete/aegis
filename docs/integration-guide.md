# Integrating an app with Aegis (plain `jose`)

> New here, or your system already has its own users? Start with the [manual in Portuguese](manual-de-integracao.md): it covers both cases step by step. This page is the reference.

For apps outside this monorepo. You need `jose` and nothing else. (Or use `@pvx/aegis`: it is this guide in ~80 lines.)

Issuer: `https://auth.example.com` (`ISSUER` env). Discovery: `{issuer}/.well-known/openid-configuration`.

## 1. Register the app (in the Aegis console)

Done once, with the Management API (`/docs/admin`). In short: create the app (`POST /admin/apps`, exact redirect URIs: absolute `http` or `https`, no fragment; prefer `https`, the code travels in the URL; `confidential: true` for server-side apps, which returns a `clientSecret` once), create its permissions (`POST /admin/apps/:id/permissions`, `{resource, action}`; the full key is `<slug>:<resource>:<action>`, and the resource may have sub-resources joined by dots, `panel.alerts`), create roles and set the matrix (`PUT /admin/apps/:id/role-permissions`, every role in one call), entitle client orgs (`PUT /admin/orgs/:id/apps/:appId`), then org owners/admins assign roles to members. An org owner can also give one member a permission outside their roles (a direct grant).

An app has a `kind`. `CONTROLLED` (the default, "Controlado pelo Aegis"): Aegis says who enters and what each person may do. `INTEGRATED` ("Integrado ao Aegis"): Aegis only signs people in, the app keeps its own permissions, and `roles` and `permissions` are always empty, so skip the permissions, the roles and the matrix above.

A user can only sign in to your app if their org is entitled to it **and** they have access to it, given to them or through an access group of the org (roles may be empty; the token has the sum). An org can also open an `INTEGRATED` app to every member. Access to Aegis itself gives none.

## 2. Login: Authorization Code + PKCE (S256 only)

```ts
import { createHash, randomBytes } from "node:crypto";
const verifier = randomBytes(32).toString("base64url"); // keep in the user's server-side session
const challenge = createHash("sha256").update(verifier).digest("base64url");
const state = randomBytes(16).toString("base64url"),
  nonce = randomBytes(16).toString("base64url");
redirect(
  `${ISSUER}/authorize?` +
    new URLSearchParams({
      response_type: "code",
      client_id: CLIENT_ID,
      redirect_uri: REDIRECT_URI, // must match a registered URI exactly
      scope: "openid profile email offline_access",
      state,
      nonce,
      code_challenge: challenge,
      code_challenge_method: "S256",
      // org: "acme",   // optional: pick the organization (slug) when the user belongs to several
    }),
);
```

If the user belongs to several eligible orgs and you did not pass `org`, Aegis shows an organization picker. The chosen org is bound to the token and to the refresh-token family.

On the callback (`redirect_uri?code=…&state=…&iss=…`): check `state`, check `iss === ISSUER`, then:

```ts
const res = await fetch(`${ISSUER}/token`, {
  method: "POST",
  headers: {
    "content-type": "application/x-www-form-urlencoded",
    // confidential clients only:
    authorization: "Basic " + btoa(`${CLIENT_ID}:${CLIENT_SECRET}`),
  },
  body: new URLSearchParams({
    grant_type: "authorization_code",
    code,
    redirect_uri: REDIRECT_URI,
    code_verifier: verifier,
    client_id: CLIENT_ID,
  }),
});
const { access_token, id_token, refresh_token, expires_in } = await res.json();
```

Codes are single use and expire after 60 s. Errors follow RFC 6749 (`{error, error_description}`).

## 3. Verify tokens with JWKS

```ts
import { createRemoteJWKSet, jwtVerify } from "jose";
const JWKS = createRemoteJWKSet(new URL(`${ISSUER}/jwks.json`)); // caches, refetches on unknown kid (key rotation)

const { payload, protectedHeader } = await jwtVerify(access_token, JWKS, {
  issuer: ISSUER,
  audience: CLIENT_ID,
  algorithms: ["RS256"],
});
if (protectedHeader.typ !== "at+jwt") throw new Error("not an access token");
```

Always verify `aud` (= your `client_id`): tokens for other apps must not work on yours. For the id_token also check `nonce` equals the one you sent.

## 4. Claims

| claim                                     | meaning                                                                                                                                                                                                                                                             |
| ----------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `sub`                                     | user id (stable, global across orgs)                                                                                                                                                                                                                                |
| `org_id`, `org_slug`, `org_role`          | the one active org, and the user's role in it (`OWNER`/`ADMIN`/`MEMBER`)                                                                                                                                                                                            |
| `roles`                                   | role names the user holds **in your app**                                                                                                                                                                                                                           |
| `permissions`                             | full keys `<app-slug>:<resource>:<action>` of **your app only**: the roles' permissions plus the member's direct grants. No wildcards, and a parent does not imply its sub-resources (`panel` does not grant `panel.alerts`). Aegis does not interpret them; you do |
| `sid`                                     | Aegis SSO session id                                                                                                                                                                                                                                                |
| `auth_time`                               | when the person signed in, in seconds. Keep it in your session: `user.signed_out` (section 8) is compared with it                                                                                                                                                   |
| `amr`, `acr`                              | how the user authenticated: `pwd`, or `fed` (Google) → `urn:aegis:acr:password`; + `otp` (authenticator app) or `rec` (recovery code) → `urn:aegis:acr:mfa`; `hwk`,`user` (passkey) → `urn:aegis:acr:phr`                                                           |
| `scope`, `client_id`, `jti`, `iat`, `exp` | usual                                                                                                                                                                                                                                                               |

Authorize with a plain membership check: `claims.permissions.includes("uoe:users:write")`.

Levels, lowest to highest: `urn:aegis:acr:password` < `urn:aegis:acr:mfa` (password + authenticator code) < `urn:aegis:acr:phr` (passkey, phishing-resistant). Need a second factor for a sensitive app? Set `requireMfa` on the app (admin; mfa or phr both satisfy it) or send `acr_values=urn:aegis:acr:mfa`. Need a passkey specifically? Send `acr_values=urn:aegis:acr:phr`. Either way, check `acr` in the token (a higher level satisfies a lower one). With `prompt=none` a missing step answers `interaction_required`.

**Asking again before something sensitive.** Send `prompt=login` (always ask) or `max_age=<seconds>` (ask when the last sign-in is older). The person sees "Confirme que é você" with their email filled in, and also confirms the second factor when they have one. These parameters travel through the browser, which can remove them, so before you act check in the id_token that `auth_time` is recent **and** that `sub` is the person you asked. With the SDK: `authorizeUrl({ maxAge: 0 })`; `handleCallback` checks `auth_time`, you compare `sub`. An `amr` of only `fed` does not count: Google may let someone in without asking for anything (the SDK refuses it). Keep the returned `authAfter` with the other values. With `prompt=none`, a sign-in older than `max_age` answers `login_required`.

Access tokens live 5 minutes by default. Roles and permissions are fixed at issue/refresh time; changes apply on the next refresh.

## 5. Refresh

Request `offline_access` to receive a refresh token. Rotate on every use:

```ts
body: new URLSearchParams({ grant_type: "refresh_token", refresh_token, client_id: CLIENT_ID });
```

Each response carries a **new** refresh token; store it and discard the old one. Using an old one again (or two requests racing with the same token) is treated as theft: the whole token family is revoked and the user must sign in again. So serialize refreshes per session. A refresh token expires after 30 days without use, and 90 days after the sign-in none works, however often it was used. `invalid_grant` means: send the user through login.

## 6. Logout

`GET {issuer}/logout?id_token_hint=<id_token>&post_logout_redirect_uri=<registered URI>&state=…`. The redirect URI must be pre-registered (exact match). This ends the Aegis session, revokes its refresh tokens and tells every application the person entered with it; access tokens already issued live until `exp`.

An `INTEGRATED` application only ends its own session: it needs no call to Aegis. If it does call `/logout`, only its own refresh tokens end, and the person stays signed in to Aegis and to the other applications.

**Being told** ([OpenID Connect Back-Channel Logout](https://openid.net/specs/openid-connect-backchannel-1_0.html)): with an address in "Aviso de saída", on the application's page, your server gets a `POST` with the form field `logout_token` when the person leaves Aegis or another controlled application.

```ts
const { sub, sid } = await aegis.verifyLogoutToken(String((await req.formData()).get("logout_token"))); // throws if it is not from Aegis
```

- Keep the `sid` claim in your session. End every session that has it, and answer `200` even when there is none.
- A session opened with a password of your own has no `sid` and stays.
- Without the SDK: a JWT signed like the others, with `typ` `logout+jwt`, `iss`, `aud` (your `client_id`), `sub`, `sid`, `events` with the member `http://schemas.openid.net/event/backchannel-logout`, and never a `nonce`. It lives two minutes.
- Anything but `2xx` within 10 seconds is tried again for about two days, with a new token each time.
- A session that only expires, a suspension or a new password sends no logout token: section 8 covers the last two.

`GET {issuer}/userinfo` with the access token returns `sub`, org claims and (by scope) `name`, `picture` and `email`.

`picture` (also in the id_token and in the members of `/v1`) is the address of the person's picture, absent without one. It opens without a session, so it works in an `<img>`. It changes with the picture and the old address stops working: take the new one at each sign-in.

## 7. Manage organizations and people from your server

For an application that creates its own companies and users. Someone who manages applications in Aegis switches on "Gerenciar empresas e usuários" on the
application's page; it needs a client secret.

```
POST {issuer}/token
  grant_type=client_credentials   (client_secret_basic or client_secret_post)
-> { "access_token": "...", "expires_in": ..., "scope": "provisioning" }
```

Use that token as `Authorization: Bearer` on `{api}/v1` (never in a browser). `{api}` is the address of the API, `https://api.aegis.example.com` (`apiUrl` in the SDK); `{issuer}/v1` also answers. The full reference is in `/docs` of a development server, tag Provisioning.

```
POST /v1/orgs                  { "name": "ACME", "external_ref": "your-id" }
POST /v1/orgs/{id}/members     { "email": "joao@acme.com", "name": "João", "roles": ["agent"], "delivery": "email" }
PATCH /v1/orgs/{id}/members/{user_id}   { "roles": ["supervisor"] }   or   { "active": false }
DELETE /v1/orgs/{id}/members/{user_id}
```

- `roles` is optional: without it the person enters with no role. For an `INTEGRATED` app it is ignored, and always comes back empty.
- You reach only organizations you created or that were handed to you (others are `404`), and only your own roles (`422`).
- People may also come from an access group of the company. You see them with the roles the group gives. You can add roles and stop the person for yourself (`active: false`), but not take away what the group gives (`409`).
- Adding a person answers `created` (a new account, waiting for activation), `invited` (they have an account and must accept; there is
  no `user_id` until then) or `member` (already in the organization). `user_id` is the `sub` of their tokens.
- `delivery: "link"` gives you the link to send yourself. The email then stays unverified.
- Repeating a create call is safe: the same `external_ref` or email never makes a second one.
- `active: false` stops a person or an organization in your application only. Their refresh tokens end at once; access tokens by TTL.
- Send `Aegis-On-Behalf-Of: <user_id>` on a write to name who asked. The audit shows your application and that person.

## 8. Webhooks: know at once that access changed

Your own session outlives a suspension in Aegis. Someone who manages applications in Aegis sets an address on the application's page, and Aegis calls it
within seconds of a change:

| `type`            | `data`                                           | What to do                                                                                                                                                                                  |
| ----------------- | ------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `member.updated`  | `org_id`, `user_id`, `access`, `roles`, `reason` | `access: false`: end this person's sessions in that organization. Otherwise store `roles`                                                                                                   |
| `org.updated`     | `org_id`, `name`, `access`, `reason`             | `access: false`: close the organization in your application                                                                                                                                 |
| `user.signed_out` | `user_id`, `before`                              | the password or the factors were reset: end the person's sessions whose `auth_time` (token claim, in seconds) is before `before`. A newer sign-in stays                                     |
| `user.deleted`    | `user_id`                                        | the account was deleted for good (after a `member.updated` with `access: false`): erase or anonymize what you keep about the person. Sent to the applications they could use at that moment |

```ts
import { verifyWebhook } from "@pvx/aegis";

const event = verifyWebhook(process.env.AEGIS_WEBHOOK_SECRET!, req.headers, await req.text()); // throws if it is not from Aegis
```

- `reason` comes only with `access: false`. `not_authorized`: the person is active in the organization (or the organization is active),
  only the use of your application was taken away. `inactive`: the account, the membership or the organization is suspended or
  gone. It is about that organization only: the same person may be active in another. In `/v1` terms, `inactive` is `blocked: true`
  on the member or on the org (or a `404`: no longer there), and `not_authorized` is everything else, `active: false` included.
- Each event carries the state of now, not the change, so handling one twice is harmless. If two cross, keep the newer `timestamp`.
- Answer `2xx` within 10 seconds and do slow work after. Anything else, a redirect included, is tried again for about two days
  with the same `webhook-id`.
- Signed with the [Standard Webhooks](https://github.com/standard-webhooks/standard-webhooks) scheme: a library of that standard
  works too. After a new secret, both sign for 24 hours.
- Your own `/v1` changes are announced too.
- As a safety net, compare with `GET /v1/orgs/{id}/members` once a day if you use `/v1`.

A small application that uses all of this is in `examples/demo-ramal`: run it with `bun run demo` while `bun dev` is running.

## Not supported (v1)

Implicit/hybrid flows, `response_mode` other than `query`, `plain` PKCE, `prompt=consent|select_account`, request objects (`request`, `request_uri`), dynamic client registration, token introspection/revocation endpoints (RFC 7662/7009), `client_secret_jwt`/`private_key_jwt`, device flow, front-channel logout, `at_hash`/`c_hash`, claims parameter, pairwise subjects, encrypted tokens, alg other than RS256, SCIM/provisioning. Unknown scopes are ignored. `email_verified` is `true` once the person used a link that Aegis sent by email.
