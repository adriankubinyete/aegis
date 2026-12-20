# Console, sign-in and API on their own addresses

Asked by the user on 2026-12-19: `aegis.example.com` is the console, `auth.aegis.example.com` is where people sign in, `api.aegis.example.com` is the API.

- One server, told apart by the `Host` header. Opt-in: without `CONSOLE_URL` and `API_URL` nothing changes.
- OIDC stays on `ISSUER`, so applications and passkeys are not touched. `/v1` answers on both.
- The console gets its own cookie through a one-time code with PKCE. It is a second key to the same session.
- Adding a passkey, an authenticator app or Google is a page of the sign-in address, also with one address.
- Compared: Keycloak (`hostname-admin`; its admin API still answers on the public host, here it does not) and Zitadel (a login app on its own domain). Both make the console an OIDC client with tokens in the browser. Not here: the cookie keeps the guards, CSRF, second-factor rules and instant sign-out that exist.
- Not shared between addresses: the light or dark theme chosen in the console (the sign-in pages follow the system).
