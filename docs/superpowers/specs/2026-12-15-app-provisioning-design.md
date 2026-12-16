# App provisioning: an application manages its organizations and members

Status: approved and built (2026-12-15). Org admins of typevox do not enter the Aegis console. Step 1 of 4 (then: webhooks, sign-in branding, typevox rollout).

## Why

Typevox (phonevox/typevox) creates companies and users from its own screens, under its own rules: a tree of
organizations (platform, white label, tenant, call center), fixed roles, seat limits, billing. Aegis will hold the
people, their passwords and who may enter. Today an application can only sign people in, so every company and user
would have to be created twice.

## Goals

- An application's server creates organizations and adds, changes and removes members in Aegis, with no person signed in.
- It reaches only organizations it created or that staff handed to it, and gives only its own roles.
- A retry never makes a second organization or member.
- The audit says which application did it and, when it says so, for whom.

## Non-goals

- The organization tree, seats, plans, departments and fine permissions (`always_sign`, `can_support`...): they stay in typevox.
- Deciding whether Maria may create João: typevox decides. Aegis limits the application, not its users.
- Webhooks, sign-in branding, bulk import, SCIM.

## Anti-goals (a failure even if it "works")

- An application takes over an account it did not create, or learns a person's other companies.
- A leaked credential reaches another application's roles, Aegis roles or the platform org.
- A suspended application keeps working until its token expires.

## Approaches considered

1. **Client credentials and a small API for applications (proposed).** The standard OAuth grant for servers; Logto
   protects its Management API the same way. Aegis adds the boundary: managed orgs and own roles only.
2. A service user with Aegis permissions on `/admin/*`. No new API, but those permissions are per org or for the whole
   platform: the credential would be as strong as staff. Rejected.
3. The admin's own token on each call. The best audit, but typevox keeps a Supabase session, not a fresh Aegis token,
   and jobs (billing, invite queue) have no person. Rejected.

## Design

### Credential

- `POST /token` accepts `grant_type=client_credentials` from a confidential application with provisioning on. Others:
  `unauthorized_client`. Staff switch it on in the console (`catalog:manage`, with a confirmation). Never the system app.
- The token is an access token (`at+jwt`, normal lifetime, no refresh token): `sub` and `client_id` = the client id,
  `aud` = `{issuer}/v1`, `scope` = `provisioning`. A person's token does not work on `/v1`; this one does not work on
  `/userinfo`.
- Every `/v1` call reads the application again: suspended or switched off means refused at once.

### What an application may touch

`OrgApplication` (the org may use the app) gains:

- `managed`: the application may manage this org. True for an org it created; staff can turn it on for another one
  (`orgs.entitlements:manage`). Never for the platform org.
- `externalRef`: the application's own id for the org, unique per application.
- `suspendedAt`: the application closed this org for itself.

`AppAccess` gains `suspendedAt`. Both refuse tokens for this application only; other applications are not affected.
`Organization` and `OrgMember` record the application that created them. An org outside the boundary answers `404`.

### API (`/v1`, JSON, every list paged, every input bounded)

| Call                                                           | Effect                                                                                    |
| -------------------------------------------------------------- | ----------------------------------------------------------------------------------------- |
| `GET /v1/roles`                                                | the application's roles                                                                   |
| `GET /v1/orgs`, `GET /v1/orgs/:id`                             | managed orgs only                                                                         |
| `POST /v1/orgs` `{ name, slug?, external_ref }`                | creates it, entitled and managed. Same `external_ref`: `200` with the existing one        |
| `PATCH /v1/orgs/:id` `{ name?, active? }`                      | `name` only if the application created it; `active: false` closes it for this application |
| `GET /v1/orgs/:id/members`                                     | people with access to this application                                                    |
| `POST /v1/orgs/:id/members` `{ email, name, roles, delivery }` | see below                                                                                 |
| `PATCH /v1/orgs/:id/members/:userId` `{ roles?, active? }`     | replaces its roles, or turns the access off and on                                        |
| `DELETE /v1/orgs/:id/members/:userId`                          | removes the access to this application                                                    |
| `POST /v1/orgs/:id/members/:userId/link` `{ delivery }`        | a new activation link, only for an account this application created that nobody activated |
| `POST`, `DELETE /v1/orgs/:id/invitations/:id(/link)`           | sends again or cancels an invitation it made                                              |

Adding a member has four results, in `status`:

| Who                               | `status`  | What happens                                                                                                |
| --------------------------------- | --------- | ----------------------------------------------------------------------------------------------------------- |
| No account                        | `created` | account waiting for activation, member, roles; returns `user_id` and the link (or Aegis emails it)          |
| Account, not in this org          | `invited` | an invitation with the roles; the person signs in and accepts. No `user_id`: it arrives as `sub` at sign-in |
| In this org, no access to the app | `member`  | access with the roles at once (the person already accepted the company)                                     |
| Already has access                | `member`  | nothing changes; roles change only through `PATCH`                                                          |

- Everyone enters as `MEMBER` of the org in Aegis. Typevox's `admin` is a typevox role and gives no power in the Aegis
  console. Staff name an owner there if the company needs one.
- Removing drops the membership too only when this application created it and no other application is in use. The
  account always stays. Aegis never lets an application delete an org.
- Suspending or removing revokes this application's refresh tokens for that person or org.

### Audit

- `AuditEvent` gains `actorAppId`. `Aegis-On-Behalf-Of: <user id>` names the person who asked; they must have access to
  this application, or `422`. The console shows "typevox, a pedido de Maria". Aegis cannot prove it: the application
  vouches for it, and the API docs say so.
- Events keep their names (`org.create`, `org.member.add`, `app_access.set`...), so the app's audit page shows them already.

### Console

- App page: the switch, what it allows, and the list of managed orgs.
- Org page, Applications: "Gerenciado pelo aplicativo", with the staff switch.

## Security notes

- Remaining risk: an application that asks for the link of a new account could use it itself. Only confidential
  applications that staff switched on can do it, it is audited, and the email stays unverified. With
  `delivery: email` the application never sees the link.
- When staff add such a waiting account to another org, its links stop working, and the application can make no more.
- `created` against `invited` tells the application that an email has an Aegis account. Accepted: rate limited and audited.
- Limits: the usual body and field limits, and a rate limit per client, not per IP.

## Tests to write first

- A person's token on `/v1`, and the application's token on `/userinfo`: refused.
- Another application's org or role, an Aegis role, the platform org: `404` or `422`.
- Suspended or switched off: the token already issued stops working.
- Existing account: never a link to set its password, never a membership before accepting.
- The same `external_ref` or email sent twice at the same time: one org, one member.
- Removing a person from typevox keeps their access to another application.
- Suspending in one application leaves sign-in to the others working.

## Typevox, later (so this step fits it)

- Sign-in: Supabase Auth takes a custom OIDC provider (`signInWithOAuth` with `custom:aegis`), so `auth.users`,
  `auth.uid()` and RLS stay. To confirm in a spike: accounts that exist are linked by email, and what Supabase does
  with an unverified one.
- Mapping: `admin`, `supervisor`, `agent`, `operador` become roles of the typevox application. `god` and
  `white_label_admin` reach other orgs through the tree, so they stay decided in typevox.
