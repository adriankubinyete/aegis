# Security

Second factors, OIDC choices and invitations, in detail. Back to the [README](../README.md).

## Second factors

- **Levels** (`src/common/acr.ts`, the only place that reads `amr`): `password` (`pwd`) < `mfa` (`otp`: password + authenticator code, or `rec`: a recovery code; email/SMS codes later) < `phr` (`hwk`+`user`: passkey, phishing-resistant). Tokens carry `acr` `urn:aegis:acr:password|mfa|phr`; discovery lists them in `acr_values_supported`.
- **When a second factor is required** (level mfa, so a passkey or a code): the application or the organization sets `requireMfa`, the user belongs to the platform org (any role), the user has enrolled any factor (a password alone never signs in a user who has one), or the RP sends `acr_values=urn:aegis:acr:mfa`. `acr_values=urn:aegis:acr:phr` asks for a passkey specifically. A session below the level goes to `/login/stepup` (`prompt=none` gets `interaction_required`); refresh re-checks the policy, so switching `requireMfa` on or enrolling a factor stops password refresh tokens at the next refresh. Step-up keeps the session id (`sid`), rotates the cookie and resets `auth_time`.
- **Adding or removing a factor** needs the strongest factor the user already has: a passkey session if they have a passkey, else a code. So a leaked password (or password + code) cannot plant the attacker's own factor. Platform members with no factor get a restricted session that can only enroll one (trust on first use: whoever holds the password first enrolls), and cannot remove their last one (`409`).
- **Passkeys**: WebAuthn with `@simplewebauthn/server`: discoverable, user verification required, `none` attestation. Challenges are server-side, single use, 5 min, bound to the user and session for step-up and enrollment. The browser side uses the native WebAuthn JSON API (`src/static/passkey.js`, console `Security` page); no client library.
- **Authenticator apps (TOTP)**: `otpauth` (RFC 6238, SHA-1, 6 digits, 30 s, ±1 step), QR code as SVG by `uqr`. One per user. The secret is encrypted at rest with `KEY_ENCRYPTION_KEY` (same AES-GCM as the signing keys). Enrollment is pending, bound to the session that started it, until its first code is confirmed (10 min). A code is accepted once (the last accepted time step is stored); 5 wrong codes in a row lock it for 15 minutes.
- **Recovery codes**: 10 single-use codes (`K7QM-2XH9-PDA4`: Crockford base32, 60 random bits, stored as SHA-256; any case, spaces optional, O read as 0 and I/L as 1; codes from the old hex format still work). Shown once: on `/login/recovery-codes` right after the user's first factor, or when regenerated on the console Security page (the old set stops working). A code signs in at level `mfa` (amr `rec`) and lets that session remove and add factors, so the user replaces the lost one on their own.
- **Staff reset**: when a user lost everything (codes included), a platform OWNER/ADMIN calls `POST /admin/users/:id/reset-factors` (console Users page): passkeys, authenticator app and codes are deleted, sessions and refresh tokens revoked, `user.factors_reset` audited. Platform OWNER/ADMIN accounts only by a platform OWNER; never yourself. Confirm the person out of band first: whoever holds the password enrolls the next factor.
- **rpID** (`WEBAUTHN_RP_ID`; default the `ISSUER` hostname, `docker-compose.yml` sets `auth.aegis.falevox.com.br`, the same host as the IdP) is permanent: changing it invalidates every passkey. Set it deliberately before the first production enrollment. `WEBAUTHN_ORIGINS` defaults to the `ISSUER` origin.
- Tests use a software authenticator (`test/soft-authenticator.ts`); it proves the server side, not a real browser or device. `examples/e2e.ts` keeps its owner passkey in `examples/.e2e-owner-passkey.json` (gitignored).

## Passwords and accounts

- **Wrong passwords**: 10 tries per minute and address, plus a wait per typed email after 10 wrong ones (1 s, 2 s, 4 s... up to 5 minutes; `src/auth/throttle.ts`). Emails with no account wait the same. A browser where the person signed in before (`__Host-aegis_known`, which opens nothing) does not wait, so a stranger cannot lock them out. `auth.login_failed` keeps the account tried and the address it came from.
- **First proof of an address**: whoever may invite can hand over a link and so make an account for an address that is not theirs. The first link that went only to the inbox and is used to set a password (`emailVerifiedAt` was empty) also removes the passkeys, authenticator app, recovery codes and Google account connected before. Never for platform members: a mailbox must not be enough there.
- **Invitations** work for 1 hour and only while whoever made them may still invite. Someone else who sends one again answers for it, and the earlier links stop working.
- **`requireMfa` of an organization** also covers the console: its members need a second factor there, whatever they open, and cannot remove the last one.
- **Email** in production always uses TLS: port 465, or STARTTLS on the others (a server without it is refused).

## OIDC choices

- Which org is in the token: `/authorize` offers the user's orgs that are entitled to the app and where they have AppAccess. One eligible org is used automatically; several show a picker, or pass `org=<slug>`. `prompt=none` returns `interaction_required` when a choice is needed.
- Refresh tokens are issued with scope `offline_access`; rotate on every use; reuse (or a race) revokes the family. Auth codes: 60 s, single use (atomic claim), SHA-256 at rest; replay revokes what the code produced.
- RS256 signing keys in DB; private JWK AES-GCM encrypted with `KEY_ENCRYPTION_KEY`. `POST /admin/signing-keys/rotate` retires the old key; it stays in the JWKS for `ACCESS_TOKEN_TTL + 5 min`.
- `/authorize` with a bad `client_id`/`redirect_uri` renders an error page and never redirects. `/token` uses RFC 6749 errors with `Cache-Control: no-store`. Not supported list: `docs/integration-guide.md`.
