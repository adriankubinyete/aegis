<div align="center">

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/brand/svg/logo-horizontal-escuro.svg">
  <img src="docs/brand/svg/logo-horizontal-claro.svg" alt="Aegis" height="64">
</picture>

**One sign-in for all your applications, with access managed per company.**

English | [Português](README.pt-BR.md)

[![npm](https://img.shields.io/npm/v/@pvx/aegis?label=%40pvx%2Faegis)](https://www.npmjs.com/package/@pvx/aegis)
[![CI](https://github.com/adriankubinyete/aegis/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/adriankubinyete/aegis/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue)](LICENSE)

</div>

Aegis is an identity server that you host yourself. Your applications send people to it to sign in, and get back who the person is, which company they came in through and what they may do.

- **Standard sign-in:** OpenID Connect, so any OIDC library works.
- **Companies, roles and permissions:** each company manages its own people.
- **Second factor:** passkeys, authenticator apps and recovery codes.
- **Web console:** people, applications, access and audit in one place (in Portuguese).
- **API and webhooks:** your server creates companies and people, and knows at once when access changes.

[Try it](#try-it) · [Integrate an application](#integrate-an-application) · [Manage access](#manage-access) · [Run in production](#run-in-production) · [Documentation](#documentation)

## Try it

You need [Bun](https://bun.sh) 1.3 or newer and Docker.

```bash
git clone https://github.com/adriankubinyete/aegis.git
cd aegis
bun install
docker compose -f docker-compose.dev.yml up -d   # PostgreSQL on port 5433
bun quickstart
```

Open the console at <http://localhost:5173/console/> and sign in as `root`, with the password that `quickstart` shows. A second factor is optional: add one in Segurança, in the console.

Use Chrome: Safari refuses the session cookie on `http://localhost`.

To see a complete application working with Aegis, keep it running and, in another terminal:

```bash
bun run demo
```

It opens on <http://localhost:4100> and shows the account to sign in with.

## Integrate an application

### 1. Register it in the console

1. In **Aplicativos**, choose **Novo aplicativo**. The redirect URI must be exactly the one your code sends, such as `https://app.example.com/callback`.
2. Keep the **Client ID** and the **Client secret**. The secret is shown only once.
3. Create the permissions (such as `orders:read`) and the roles that group them.
4. In **Organizações**, open the company, allow the application for it, and give access to its members.

Someone without access to the application cannot sign in to it, even with an Aegis account.

### 2. Add the sign-in

With Node 20 or newer, or Bun:

```bash
npm install @pvx/aegis
```

```ts
import { can, createAegis } from "@pvx/aegis";

const aegis = createAegis({
  issuer: "https://auth.example.com", // the address of your Aegis
  clientId: process.env.AEGIS_CLIENT_ID!,
  clientSecret: process.env.AEGIS_CLIENT_SECRET,
  redirectUri: "https://app.example.com/callback",
});

// GET /login: keep `saved` in the person's session, on the server, and redirect to `url`
const { url, ...saved } = aegis.authorizeUrl();

// GET /callback: check the return and open your own session
const tokens = await aegis.handleCallback(new URL(req.url).searchParams, saved);
const claims = await aegis.verifyAccessToken(tokens.access_token);

claims.sub; // who it is: never changes
claims.org_id; // the company they came in through: filter your data by it
can(claims, "my-app:orders:read"); // what they may do: check it on the server
```

The [SDK documentation](packages/sdk/README.md) covers token refresh, sign-out and the rest.

**Another language?** Configure any OpenID Connect library with:

| Setting               | Value                                         |
| --------------------- | --------------------------------------------- |
| Discovery             | `{issuer}/.well-known/openid-configuration`   |
| Flow                  | Authorization Code with PKCE `S256`           |
| Scopes                | `openid profile email`                        |
| Client authentication | `client_secret_basic` or `client_secret_post` |

### 3. React when access changes

Your application's session stays open when someone is suspended in Aegis. Set a webhook on the application's page to end it within seconds: [example](packages/sdk/README.md#webhooks).

### Ready-made examples

| Example                                      | What it shows                                               |
| -------------------------------------------- | ----------------------------------------------------------- |
| [`examples/demo-app-a`](examples/demo-app-a) | The smallest sign-in, in one file                           |
| [`examples/demo-ramal`](examples/demo-ramal) | A product with sign-in, a team page, companies and webhooks |

## Manage access

### In the console

| To                                    | Go to                                                                             |
| ------------------------------------- | --------------------------------------------------------------------------------- |
| Create a company                      | **Organizações → Nova organização**                                               |
| Bring in a person                     | The company's page → **Convidar membro**                                          |
| Allow an application for a company    | The company's page → **Aplicativos**                                              |
| Give access to several people at once | The company's page → **Grupos de acesso**: whoever is in the group gets its roles |
| Say what each role may do             | The application's page → **Matriz**                                               |
| Suspend an account everywhere         | **Usuários** → the person → **Suspender**                                         |
| Help someone who lost their phone     | **Usuários** → the person → **Redefinir o segundo fator**                         |
| See who did what                      | **Auditoria**                                                                     |
| Choose who manages Aegis itself       | **Aegis → Acesso**                                                                |

The owner and the administrators of a company manage their own members, without depending on you.

### From your server

An application can create companies and people by itself. Switch on **Gerenciar empresas e usuários** on its page and use the SDK:

```ts
import { createProvisioning } from "@pvx/aegis";

const api = createProvisioning({
  issuer: "https://auth.example.com",
  clientId: process.env.AEGIS_CLIENT_ID!,
  clientSecret: process.env.AEGIS_CLIENT_SECRET!,
});

const org = await api.createOrg({ name: "ACME", external_ref: "customer-42" });
await api.addMember(org.id, { email: "john@acme.com", name: "John", roles: ["seller"], delivery: "email" });
```

It only reaches its own companies and its own roles. All the methods are in the [SDK documentation](packages/sdk/README.md#organizations-and-people).

## Run in production

`docker-compose.yml` runs Aegis and a PostgreSQL. Set these variables:

| Variable                                  | What it is                                                                  |
| ----------------------------------------- | --------------------------------------------------------------------------- |
| `ISSUER`                                  | The public address, such as `https://auth.example.com`                      |
| `KEY_ENCRYPTION_KEY`                      | Encrypts the stored keys: `openssl rand -base64 32`                         |
| `METRICS_TOKEN`                           | Protects `/metrics`: `openssl rand -hex 32`                                 |
| `AEGIS_DB_PASSWORD`                       | Database password, letters and digits only. Or `DATABASE_URL`, for your own |
| `SEED_OWNER_LOGIN`, `SEED_OWNER_PASSWORD` | The first account, with 12 or more characters in the password               |

No port is published: point your HTTPS proxy to `aegis-idp:3000`.

> [!WARNING]
> Back up `KEY_ENCRYPTION_KEY` together with the database: without it, the stored keys are lost. And choose the domain carefully: changing it later invalidates every passkey.

Email, Google sign-in, separate addresses, logs and the first-deploy checklist are in [Operations](docs/operations.md).

## Documentation

| Document                                           | For                                                                 |
| -------------------------------------------------- | ------------------------------------------------------------------- |
| [SDK](packages/sdk/README.md)                      | Using `@pvx/aegis`, with examples                                   |
| [Integration guide](docs/integration-guide.md)     | The complete reference: tokens, errors, `/v1` API and webhooks      |
| [Integration manual](docs/manual-de-integracao.md) | Step by step, also for systems with their own users (in Portuguese) |
| [Operations](docs/operations.md)                   | Configuration, deploy, logs, metrics and releases                   |
| [Security](docs/security.md)                       | How accounts, second factors and tokens are protected               |
| [Architecture](docs/architecture.md)               | How the code is organized                                           |

In development, Aegis also serves the API reference at <http://localhost:3000/docs>.

## Development

```bash
bun dev             # Aegis and the console
bun run test        # every test (needs PostgreSQL)
bun run typecheck
bun run lint:fix
```

Work on `dev` or on a `feature/*` branch. Commits follow [Conventional Commits](https://www.conventionalcommits.org), in Portuguese.

## Credits

The moving backgrounds of the sign-in page are the work of others:

- [React Bits](https://github.com/DavidHDev/react-bits), by David Haz: Orb, Gradient ASCII, Magic Rings and Topography.
- [Paper Shaders](https://github.com/paper-design/shaders), by Paper: Smoke Ring, Color Panels and Pulsing Border.

## License

[MIT](LICENSE), except the third-party code in `apps/aegis-idp/src/static/vendor`, which keeps its own licenses ([NOTICE](apps/aegis-idp/src/static/vendor/NOTICE)).
