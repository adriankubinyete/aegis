<div align="center">

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/brand/svg/logo-horizontal-escuro.svg">
  <img src="docs/brand/svg/logo-horizontal-claro.svg" alt="Aegis" height="64">
</picture>

**Um login só para todos os seus aplicativos, com o acesso gerenciado por empresa.**

[English](README.md) | Português

[![npm](https://img.shields.io/npm/v/@pvx/aegis?label=%40pvx%2Faegis)](https://www.npmjs.com/package/@pvx/aegis)
[![CI](https://github.com/adriankubinyete/aegis/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/adriankubinyete/aegis/actions/workflows/ci.yml)
[![Licença: MIT](https://img.shields.io/badge/licen%C3%A7a-MIT-blue)](LICENSE)

</div>

O Aegis é um servidor de identidade que você mesmo hospeda. Os seus aplicativos mandam a pessoa para ele fazer login e recebem de volta quem ela é, por qual empresa entrou e o que pode fazer.

- **Login padrão:** OpenID Connect, então qualquer biblioteca OIDC funciona.
- **Empresas, papéis e permissões:** cada empresa cuida das próprias pessoas.
- **Segundo fator:** chaves de acesso, app autenticador e códigos de recuperação.
- **Console web:** pessoas, aplicativos, acessos e auditoria num lugar só.
- **API e webhooks:** o seu servidor cria empresas e pessoas, e sabe na hora quando um acesso muda.

[Testar](#testar) · [Integrar um aplicativo](#integrar-um-aplicativo) · [Gerenciar os acessos](#gerenciar-os-acessos) · [Colocar em produção](#colocar-em-produção) · [Documentação](#documentação)

## Testar

Você precisa do [Bun](https://bun.sh) 1.3 ou mais novo e do Docker.

```bash
git clone https://github.com/adriankubinyete/aegis.git
cd aegis
bun install
docker compose -f docker-compose.dev.yml up -d   # PostgreSQL na porta 5433
bun quickstart
```

Abra o console em <http://localhost:5173/console/> e entre como `root`, com a senha que o `quickstart` mostra. O segundo fator é opcional: adicione um em Segurança, no console.

Use o Chrome: o Safari recusa o cookie de sessão em `http://localhost`.

Para ver um aplicativo completo funcionando com o Aegis, deixe-o rodando e, em outro terminal:

```bash
bun run demo
```

Ele abre em <http://localhost:4100> e mostra a conta para entrar.

## Integrar um aplicativo

### 1. Cadastre no console

1. Em **Aplicativos**, escolha **Novo aplicativo**. A URI de redirecionamento precisa ser idêntica à que o seu código envia, como `https://app.example.com/callback`.
2. Guarde o **Client ID** e o **Client secret**. O secret só aparece uma vez.
3. Crie as permissões (como `pedidos:ler`) e os papéis que as juntam.
4. Em **Organizações**, abra a empresa, libere o aplicativo para ela e dê acesso aos membros.

Quem não tem acesso ao aplicativo não entra nele, mesmo com uma conta no Aegis.

### 2. Coloque o login

Com Node 20 ou mais novo, ou Bun:

```bash
npm install @pvx/aegis
```

```ts
import { can, createAegis } from "@pvx/aegis";

const aegis = createAegis({
  issuer: "https://auth.example.com", // o endereço do seu Aegis
  clientId: process.env.AEGIS_CLIENT_ID!,
  clientSecret: process.env.AEGIS_CLIENT_SECRET,
  redirectUri: "https://app.example.com/callback",
});

// GET /login: guarde `saved` na sessão da pessoa, no servidor, e redirecione para `url`
const { url, ...saved } = aegis.authorizeUrl();

// GET /callback: confira a volta e abra a sua própria sessão
const tokens = await aegis.handleCallback(new URL(req.url).searchParams, saved);
const claims = await aegis.verifyAccessToken(tokens.access_token);

claims.sub; // quem é: nunca muda
claims.org_id; // a empresa por onde entrou: filtre os seus dados por ela
can(claims, "meu-app:pedidos:ler"); // o que pode fazer: confira no servidor
```

A [documentação do SDK](packages/sdk/README.md#português) cobre renovação de tokens, logout e o resto.

**Outra linguagem?** Configure qualquer biblioteca OpenID Connect com:

| Configuração            | Valor                                         |
| ----------------------- | --------------------------------------------- |
| Descoberta              | `{issuer}/.well-known/openid-configuration`   |
| Fluxo                   | Authorization Code com PKCE `S256`            |
| Escopos                 | `openid profile email`                        |
| Autenticação do cliente | `client_secret_basic` ou `client_secret_post` |

**Seu sistema já tem usuários e permissões próprios?** Cadastre-o como integrado e siga [essa parte do manual](docs/manual-de-integracao.md#integrado-ao-aegis).

### 3. Reaja quando um acesso mudar

A sessão do seu aplicativo continua aberta quando alguém é suspenso no Aegis. Configure um webhook na página do aplicativo para encerrá-la em segundos: [exemplo](packages/sdk/README.md#webhooks-1).

### Exemplos prontos

| Exemplo                                      | O que mostra                                              |
| -------------------------------------------- | --------------------------------------------------------- |
| [`examples/demo-app-a`](examples/demo-app-a) | O menor login possível, num arquivo só                    |
| [`examples/demo-ramal`](examples/demo-ramal) | Um produto com login, tela de equipe, empresas e webhooks |

## Gerenciar os acessos

### Pelo console

| Para                                   | Vá em                                                                                |
| -------------------------------------- | ------------------------------------------------------------------------------------ |
| Criar uma empresa                      | **Organizações → Nova organização**                                                  |
| Trazer uma pessoa                      | A página da empresa → **Convidar membro**                                            |
| Liberar um aplicativo para uma empresa | A página da empresa → **Aplicativos**                                                |
| Dar acesso a várias pessoas de uma vez | A página da empresa → **Grupos de acesso**: quem está no grupo recebe os papéis dele |
| Dizer o que cada papel pode            | A página do aplicativo → **Matriz**                                                  |
| Suspender uma conta em tudo            | **Usuários** → a pessoa → **Suspender**                                              |
| Ajudar quem perdeu o celular           | **Usuários** → a pessoa → **Redefinir o segundo fator**                              |
| Ver quem fez o quê                     | **Auditoria**                                                                        |
| Escolher quem mexe no próprio Aegis    | **Aegis → Acesso**                                                                   |

O dono e os administradores de uma empresa cuidam dos próprios membros, sem depender de você.

### Pelo seu servidor

Um aplicativo pode criar empresas e pessoas sozinho. Ligue **Gerenciar empresas e usuários** na página dele e use o SDK:

```ts
import { createProvisioning } from "@pvx/aegis";

const api = createProvisioning({
  issuer: "https://auth.example.com",
  clientId: process.env.AEGIS_CLIENT_ID!,
  clientSecret: process.env.AEGIS_CLIENT_SECRET!,
});

const org = await api.createOrg({ name: "ACME", external_ref: "cliente-42" });
await api.addMember(org.id, { email: "joao@acme.com", name: "João", roles: ["vendedor"], delivery: "email" });
```

Ele só alcança as próprias empresas e os próprios papéis. Todos os métodos estão na [documentação do SDK](packages/sdk/README.md#organizações-e-pessoas).

## Colocar em produção

O `docker-compose.yml` sobe o Aegis e um PostgreSQL. Defina estas variáveis:

| Variável                                  | O que é                                                                   |
| ----------------------------------------- | ------------------------------------------------------------------------- |
| `ISSUER`                                  | O endereço público, como `https://auth.example.com`                       |
| `KEY_ENCRYPTION_KEY`                      | Cifra as chaves guardadas: `openssl rand -base64 32`                      |
| `METRICS_TOKEN`                           | Protege o `/metrics`: `openssl rand -hex 32`                              |
| `AEGIS_DB_PASSWORD`                       | Senha do banco, só letras e números. Ou `DATABASE_URL`, para um banco seu |
| `SEED_OWNER_LOGIN`, `SEED_OWNER_PASSWORD` | A primeira conta, com 12 ou mais caracteres na senha                      |

Nenhuma porta é publicada: aponte o seu proxy HTTPS para `aegis-idp:3000`.

> [!WARNING]
> Faça backup da `KEY_ENCRYPTION_KEY` junto com o banco: sem ela, as chaves guardadas se perdem. E escolha bem o domínio: mudar depois invalida todas as chaves de acesso.

E-mail, login com Google, endereços separados, logs e a lista do primeiro deploy estão em [Operação](docs/operations.md) (em inglês).

## Documentação

| Documento                                            | Para quê                                                               |
| ---------------------------------------------------- | ---------------------------------------------------------------------- |
| [SDK](packages/sdk/README.md#português)              | Usar o `@pvx/aegis`, com exemplos                                      |
| [Manual de integração](docs/manual-de-integracao.md) | Passo a passo, também para sistemas com usuários próprios              |
| [Guia de integração](docs/integration-guide.md)      | A referência completa: tokens, erros, API `/v1` e webhooks (em inglês) |
| [Operação](docs/operations.md)                       | Configuração, deploy, logs, métricas e releases (em inglês)            |
| [Segurança](docs/security.md)                        | Como contas, segundo fator e tokens são protegidos (em inglês)         |
| [Arquitetura](docs/architecture.md)                  | Como o código é organizado (em inglês)                                 |

Em desenvolvimento, o Aegis também serve a referência da API em <http://localhost:3000/docs>.

## Desenvolvimento

```bash
bun dev             # o Aegis e o console
bun run test        # todos os testes (precisa do PostgreSQL)
bun run typecheck
bun run lint:fix
```

Trabalhe na `dev` ou numa branch `feature/*`. Os commits seguem [Conventional Commits](https://www.conventionalcommits.org), em português.

## Licença

[MIT](LICENSE)
