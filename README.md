<div align="center">

# Aegis

**O provedor de identidade central da empresa: um único login para todos os apps, com acesso por organização.**

![runtime](https://img.shields.io/badge/runtime-Bun-f9f1e1?logo=bun&logoColor=black)
![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178c6?logo=typescript&logoColor=white)
![Fastify](https://img.shields.io/badge/Fastify-5-000000?logo=fastify&logoColor=white)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-17-4169e1?logo=postgresql&logoColor=white)
![OIDC](https://img.shields.io/badge/OpenID-Connect-f78c40?logo=openid&logoColor=white)
![lint](https://img.shields.io/badge/lint-Biome-60a5fa?logo=biome&logoColor=white)

</div>

---

## Recursos

- **OpenID Connect**: Authorization Code + PKCE, refresh tokens com rotação e detecção de reuso, discovery e JWKS. Qualquer cliente OIDC padrão funciona.
- **Multi-tenant**: os usuários são globais; o acesso é por organização e por aplicativo, com papéis e permissões (`<app>:<recurso>:<ação>`) no token.
- **Segundo fator**: chaves de acesso (passkeys), apps autenticadores e códigos de recuperação. Apps e organizações podem exigir segundo fator; um app pode pedir uma chave de acesso (`acr_values`).
- **Delegação**: os administradores de uma organização cliente gerenciam os próprios membros, dentro de limites que o servidor garante.
- **Convites**: link de 1 hora, por e-mail (SMTP) ou enviado à mão, com uma página para criar a conta ou aceitar com uma conta existente. Dá para reenviar, copiar outro link ou cancelar.
- **Contas sem organização**: a equipe cria a conta e envia o link de ativação na hora ou depois. A pessoa escolhe a própria senha, e também pode redefini-la pelo login.
- **Proteção do login**: espera crescente após senhas erradas, e o histórico guarda o IP e o navegador de cada entrada e de cada falha.
- **Grupos de acesso**: cada empresa cria os seus (Suporte, Comercial), e quem está no grupo entra nos aplicativos dele, com os papéis certos. O próprio Aegis também tem grupos, para dizer quem mexe no quê.
- **Ciclo de vida das contas**: quem tem essa permissão no Aegis suspende ou exclui uma conta, encontra as que ninguém usa (sem organização, sem aplicativo ou sem uso há 90 dias) e as exclui em lote.
- **Login com Google** (opcional), para quem já tem conta.
- **Integração por servidor**: um app pode criar empresas e pessoas pela API `/v1` e receber avisos assinados (webhooks) quando um acesso muda.
- **Console de administração** em `/console/`: visão geral, organizações, aplicativos, papéis, usuários, auditoria, saúde, perfil e segurança de cada pessoa, dois visuais (`modern` e `cgit`) com cores personalizadas.
- **Operação**: auditoria, métricas Prometheus, health checks, logs legíveis no console e em JSON num arquivo com rotação (segredos ocultos), Redis opcional para várias réplicas.

## Como um app faz login

```mermaid
sequenceDiagram
  participant U as Usuário
  participant A as Seu app
  participant I as Aegis
  U->>A: abre o app
  A->>I: redireciona para /authorize (PKCE)
  I->>U: tela de login, segundo fator se exigido
  I->>A: volta com um code
  A->>I: POST /token
  I->>A: access token (organização, papéis, permissões)
  A->>A: valida o token com o JWKS
```

O seu app nunca vê a senha e valida os tokens sozinho: não há chamada ao Aegis a cada requisição.

## Início rápido

> [!IMPORTANT]
> Você precisa do [Bun](https://bun.sh) ≥ 1.3 e de um PostgreSQL acessível (`docker compose -f docker-compose.dev.yml up -d` sobe um na porta 5433).

```bash
bun install
bun quickstart
```

O `bun quickstart` pode rodar de novo a qualquer momento: cada etapa pula o que já está feito.

1. Cria o `.env` na raiz a partir do `.env.example`, com chaves novas. Um `.env` existente nunca é alterado.
2. Aplica as migrations do banco.
3. Adiciona dados de demonstração: uma organização, o app `demo-a` e um membro `jane@demo.test`.
4. Sobe o IdP (`http://localhost:3000`) e o console (`http://localhost:5173/console/`).

Entre no console com o usuário `root`. A senha é aleatória: o quickstart a mostra no primeiro uso, e ela fica no `.env` (`SEED_OWNER_PASSWORD`). Quem mexe no Aegis precisa de um segundo fator: o primeiro login pede para você configurar um.

> [!TIP]
> Use o Chrome para logins locais: o cookie de sessão tem o prefixo `__Host-`, que o Safari recusa em `http://localhost`.

## Integrar um app

1. No console, crie o **aplicativo** (URIs de redirecionamento exatas), as **permissões** e os **papéis**.
2. **Libere** o app para uma organização e dê acesso aos membros, ou **convide** pessoas.
3. No seu app, use qualquer biblioteca OIDC (ou o [`@pvx/aegis`](packages/sdk), ou `jose` puro) apontando para `https://auth.example.com`.

Passo a passo, com código: [manual de integração](docs/manual-de-integracao.md). Ele cobre os sistemas que deixam o acesso com o Aegis e os que já têm usuários próprios e só querem o login. A referência completa é o [guia de integração](docs/integration-guide.md) (em inglês). A referência da API é servida pelo IdP em `/docs` (integração) e `/docs/admin` (gestão), só fora de produção.

## Estrutura do projeto

| Caminho              | O que é                                                                                 |
| -------------------- | --------------------------------------------------------------------------------------- |
| `apps/aegis-idp`     | O provedor de identidade (Fastify, Prisma). Também serve o console e as telas de login. |
| `apps/aegis-console` | O console de administração (React, Vite, Tailwind).                                     |
| `packages/contracts` | Tipos da API, gerados a partir da especificação OpenAPI.                                |
| `packages/sdk`       | Um helper OIDC pequeno para os apps.                                                    |
| `examples/`          | Apps de demonstração. `bun run demo` sobe o Ramal: login com marca, equipe e avisos.    |
| `docs/`              | Guia de integração, arquitetura, segurança e operação (em inglês).                      |

## Configuração

Há um arquivo só, o `.env` na raiz do repositório, para desenvolvimento. Em produção, defina as variáveis no Dokploy.

| Variável                                   | Obrigatória  | Para quê                                                                                                       |
| ------------------------------------------ | :----------: | -------------------------------------------------------------------------------------------------------------- |
| `DATABASE_URL`                             | uma das duas | Conexão com o seu PostgreSQL. É a usada em desenvolvimento                                                     |
| `AEGIS_DB_PASSWORD`                        | uma das duas | Só em produção: o compose sobe um PostgreSQL com esta senha (letras e números, fixa após criar)                |
| `KEY_ENCRYPTION_KEY`                       |      ✅      | Cifra as chaves de assinatura e os segredos dos apps autenticadores (32 bytes, base64)                         |
| `ISSUER`                                   |      ✅      | URL pública do IdP, por exemplo `https://auth.example.com`                                                     |
| `CONSOLE_URL`, `API_URL`                   |              | Endereços próprios para o console e a API, os dois ou nenhum. Vazios: tudo no `ISSUER`                         |
| `METRICS_TOKEN`                            | em produção  | Bearer token do `/metrics`                                                                                     |
| `SERVICE_NAME`                             |              | Nome no app autenticador e na chave de acesso. Padrão: `Aegis Identity Provider`                               |
| `HELP_URL`, `PRIVACY_URL`                  |              | Links "Ajuda" e "Privacidade" nas telas de login (`https://...`). Vazio: o link não aparece                    |
| `WEBAUTHN_RP_ID`                           |              | Domínio das chaves de acesso. Padrão: o host do `ISSUER`                                                       |
| `WEBAUTHN_ORIGINS`                         |              | Origens que podem usar chaves de acesso, separadas por vírgula. Padrão: a do `ISSUER`                          |
| `SEED_OWNER_LOGIN`, `SEED_OWNER_PASSWORD`  |              | Primeira conta, com acesso total (ex.: `root`), criado no primeiro boot. Em produção: 12+ caracteres           |
| `STAFF_ALLOWED_IPS`                        |              | IPs e faixas de onde quem mexe no Aegis pode usar o console. Vazio: de qualquer lugar                          |
| `SMTP_HOST`, `MAIL_FROM`                   |              | E-mails de convite, ativação e nova senha. Sem eles, o console mostra o link                                   |
| `SMTP_PORT`                                |              | Padrão: 587 (STARTTLS). Use 465 para TLS direto. Em produção, o TLS é obrigatório                              |
| `SMTP_USER`, `SMTP_PASSWORD`               |              | Login no servidor SMTP. No Gmail, use uma senha de app                                                         |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` |              | Login com Google. [Como criar](docs/operations.md#sign-in-with-google-optional)                                |
| `REDIS_URL`                                |              | Rate limit e cache de leitura compartilhados entre réplicas                                                    |
| `TRUST_PROXY`                              |              | Quantidade de proxies na frente do IdP (1 atrás do Dokploy). Com o número errado, o IP do histórico sai errado |
| `CONSOLE_LOG_LEVEL`, `LOG_LEVEL`           |              | Nível do log no console (padrão `info`) e no arquivo (padrão `debug`)                                          |
| `LOG_RETENTION_DAYS`, `LOG_MAX_SIZE`       |              | Arquivos de log mantidos (padrão 14) e rotação extra por tamanho (ex.: `20m`)                                  |
| `LOG_FILE`                                 |              | `false` desliga o arquivo de log                                                                               |

## Scripts

Rode a partir da raiz do repositório.

| Comando                     | O que faz                                                                    |
| --------------------------- | ---------------------------------------------------------------------------- |
| `bun quickstart`            | Tudo acima, num comando só                                                   |
| `bun dev`                   | IdP e console juntos (`dev:idp`, `dev:console` para um só)                   |
| `bun run db:migrate`        | Aplica as migrations novas                                                   |
| `bun run db:seed`           | Adiciona os dados de demonstração (pula se já existirem)                     |
| `bun run db:reset`          | ⚠️ Apaga **todos** os dados e reaplica as migrations (só em desenvolvimento) |
| `bun run db:studio`         | Abre o Prisma Studio para navegar nos dados                                  |
| `bun run test`              | Roda todos os testes (precisa do PostgreSQL)                                 |
| `bun run lint` / `lint:fix` | Biome: lint e formatação                                                     |
| `bun run lint:deps`         | Regras de arquitetura entre módulos                                          |
| `bun run typecheck`         | TypeScript em todos os pacotes                                               |
| `bun run build`             | Gera o build do console em `apps/aegis-console/dist`                         |
| `bun run generate`          | Regenera `packages/contracts` a partir da API                                |
| `bun run e2e`               | Login de ponta a ponta com o app de demonstração (só em banco descartável)   |
| `bun run release`           | Nova versão e changelog, a partir dos commits                                |

Um hook de pre-commit roda lint, regras de arquitetura, typecheck e a checagem dos contratos. Não há workers em segundo plano: tudo roda no processo do IdP.

## Deploy

O Dokploy faz o deploy da `main` com o `docker-compose.yml` (IdP + PostgreSQL, se você não usar um externo). Aponte o domínio para `aegis-idp:3000`. O console e a API podem ter endereços próprios (`aegis.`, `api.aegis.` e `auth.aegis.`), no mesmo serviço: [como fazer](docs/operations.md#three-addresses-optional). Obrigatórias ali: `AEGIS_DB_PASSWORD` (ou `DATABASE_URL`, para um banco seu), `ISSUER`, `KEY_ENCRYPTION_KEY` e `METRICS_TOKEN`. Os logs ficam legíveis na tela de logs do Dokploy e, em JSON, no volume `aegis-idp-logs`. Detalhes: [docs/operations.md](docs/operations.md) (em inglês).

> [!WARNING]
> - Faça backup da `KEY_ENCRYPTION_KEY` junto com o banco. Sem ela, as chaves guardadas não podem ser lidas.
> - Defina `WEBAUTHN_RP_ID` antes da primeira chave de acesso. Mudar depois invalida todas as chaves de acesso.

## Documentação

O manual de integração está em português. Os demais documentos técnicos, em inglês.

| Documento                                            | Conteúdo                                                                   |
| ---------------------------------------------------- | -------------------------------------------------------------------------- |
| [Manual de integração](docs/manual-de-integracao.md) | Por onde começar: sistema novo ou com usuários próprios, com exemplos      |
| [Guia de integração](docs/integration-guide.md)      | Referência: claims do token, erros, `/v1`, webhooks, o que não é suportado |
| [Arquitetura](docs/architecture.md)                  | Módulos, modelo de dados, regras de delegação, cache, ferramentas          |
| [Segurança](docs/security.md)                        | Segundo fator, senhas, convites, recuperação, escolhas de OIDC             |
| [Operação](docs/operations.md)                       | Deploy, métricas, logs, auditoria, limites conhecidos                      |

## Roadmap

- [x] OIDC com organizações, papéis e permissões
- [x] Chaves de acesso, apps autenticadores, códigos de recuperação
- [x] Console de administração, auditoria, convites por e-mail
- [x] Logs legíveis com arquivo JSON e rotação
- [x] Telas de login e console em português
- [x] Console sobre shadcn: barra lateral, Ctrl K, breadcrumb, tabelas paginadas, toasts
- [x] Matriz de papéis × permissões em lote, sub-recursos (`panel.alerts`) e exceções por membro, com auditoria
- [x] Listas paginadas no servidor (cursor, busca, ordem e filtros) e auditoria por aplicativo
- [x] Ícones de organização e fotos de usuário; o Aegis como app de sistema, liberado em toda organização
- [x] Permissões do Aegis vindas dos papéis no banco, editáveis na matriz, sem escalada (o dono vê usuários e auditoria da própria empresa)
- [x] Redefinição de senha, ativação de conta e verificação de e-mail (pelo link enviado por e-mail)
- [x] Limpeza de sessões, códigos, tokens e links vencidos (30 dias depois)
- [x] Login com Google (para quem já tem conta; opcional, com `GOOGLE_CLIENT_ID`)
- [x] `prompt=login` e `max_age` (o app pede a senha de novo antes de algo sensível)
- [x] Provisionamento por app: `client_credentials` e a API `/v1` (o app cria empresas e pessoas só nas organizações e nos papéis dele, com auditoria)
- [x] Avisos (webhooks) assinados para os apps quando alguém é suspenso, removido ou muda de papel
- [x] Marca por app na tela de login e nos e-mails (ícone, nome e cor)
- [x] Visão geral com acessos por dia e pendências
- [x] Auditoria de segurança: espera após senhas erradas, convites de 1 hora, IP e navegador no histórico
- [x] Ícone por app: PNG, JPEG ou WebP (até 256 KB, guardado no Aegis), mostrado na tela de login e no console (o app vem do `return_to`, sem parâmetro novo)
- [x] Um só `.env` na raiz, banco próprio ou do compose, e senha do `root` gerada no primeiro uso
- [x] Restrição por IP do console para quem mexe no Aegis
- [x] Exclusão de usuário, filtro de contas sem uso e exclusão em lote
- [x] Avisos com o motivo da falta de acesso (`not_authorized` ou `inactive`) e de conta excluída
- [x] Manual de integração em português, para sistemas novos e para os que já têm usuários próprios
- [x] Perfil com todos os acessos da pessoa e página de segurança em cartões
- [ ] Primeiro deploy: veja a [lista do que conferir](docs/operations.md#before-the-first-deploy) (em inglês)
- [ ] Botão do Google nas páginas de convite e de ativação
- [ ] Marca por revenda e domínio próprio na tela de login

## Contribuindo

Trabalhe na `dev` ou numa branch `feature/*`: todo push na `main` faz deploy. Os commits seguem [Conventional Commits](https://www.conventionalcommits.org) em português; veja o [CLAUDE.md](CLAUDE.md) para as regras do projeto. Telas e o README ficam em português; a API, o código e os logs, em inglês.

## Licença

[MIT](LICENSE)
