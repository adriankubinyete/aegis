# Manual de integração do Aegis

Como colocar o botão **"Entrar com o Aegis"** no seu sistema. Você não precisa conhecer o código do Aegis: ele é um provedor **OpenID Connect** (OIDC) comum, e qualquer biblioteca OIDC conversa com ele.

Há dois tipos de aplicativo, com os mesmos nomes no console:

- **[Controlado pelo Aegis](#controlado-pelo-aegis)**: o Aegis decide quem entra e o que cada pessoa pode fazer.
- **[Integrado ao Aegis](#integrado-ao-aegis)**: o Aegis só faz o login, como um "Entrar com o Google", e o seu sistema cuida das próprias permissões.

A referência técnica completa, com todos os campos e erros, é o [guia de integração](integration-guide.md) (em inglês).

## Qual é o seu tipo?

A diferença está em **quem decide o que a pessoa pode fazer**.

|                               | Controlado                             | Integrado                            |
| ----------------------------- | -------------------------------------- | ------------------------------------ |
| Quem é a pessoa               | Aegis                                  | Aegis (no login por ele)             |
| Quem pode entrar pelo Aegis   | Aegis                                  | Aegis **e** o seu sistema            |
| O que ela pode fazer          | Papéis e permissões do Aegis, no token | As regras que você já tem            |
| Cadastro de usuários          | Só no Aegis                            | No seu sistema, com um vínculo       |
| Login próprio (senha)         | Não existe                             | Continua funcionando, se você quiser |
| Matriz de papéis × permissões | Você usa                               | Não existe: o console a esconde      |
| O que muda no seu banco       | Guardar o `sub` e o `org_id`           | Uma tabela nova de vínculos          |

Ficou entre os dois? Se o seu sistema já tem usuários ou permissões próprias, escolha o integrado. A equipe do Aegis pode trocar o tipo depois, na página do aplicativo. Ao passar para integrado, os papéis e as permissões param de ir no token.

## O que vale para os dois

### Cinco palavras

- **Organização**: a empresa a que a pessoa pertence. Uma pessoa pode estar em várias.
- **`sub`**: o identificador da pessoa no Aegis. Nunca muda. **É por ele que você reconhece alguém**, nunca pelo e-mail.
- **`org_id`**: a organização em que ela entrou desta vez.
- **ID token**: diz quem entrou e quando. Serve para abrir a sessão.
- **Access token**: diz o que a pessoa pode fazer no seu app. Só o controlado precisa dele.

### O caminho do login

```mermaid
sequenceDiagram
  participant P as Pessoa
  participant S as Seu sistema
  participant A as Aegis
  P->>S: clica em "Entrar com o Aegis"
  S->>A: redireciona para /authorize
  A->>P: pede a senha e, se preciso, o segundo fator
  A->>S: volta para a sua URL com um code
  S->>A: troca o code pelos tokens, de servidor para servidor
  S->>P: abre a sessão do seu sistema
```

Você nunca vê a senha. E a sessão da pessoa no seu sistema continua sendo **sua**: um cookie seu, com a duração que você escolher.

### Passo 1: cadastrar o aplicativo

Quem faz é a equipe do Aegis, no console. Mande para ela:

1. O **nome** do sistema e um apelido curto e definitivo (o _slug_, por exemplo `vendas`).
2. A **URL de retorno**, por exemplo `https://vendas.exemplo.com.br/auth/aegis/callback`. Precisa ser idêntica à que o seu código envia, até a barra no final. Mande também a de desenvolvimento.
3. A **URL pós-logout**, para onde a pessoa vai depois de sair. É opcional.
4. O **endereço do aviso de saída**, por exemplo `https://vendas.exemplo.com.br/auth/aegis/saida`. É opcional; veja [Sair](#sair).
5. O **tipo**: controlado ou integrado.
6. Se o sistema tem servidor (**confidencial**) ou roda só no navegador ou celular (**público**).

Você recebe:

| Valor           | O que fazer com ele                                                          |
| --------------- | ---------------------------------------------------------------------------- |
| `client_id`     | Pode ser público                                                             |
| `client_secret` | Só no servidor, como uma senha. Aparece **uma vez**. Cliente público não tem |
| Issuer          | O endereço do Aegis, por exemplo `https://auth.example.com`                  |

### Passo 2: liberar o acesso

Ter conta no Aegis **não basta** para entrar no seu sistema. No console:

1. Em **Organizações → a empresa → Aplicativos**, alguém da equipe do Aegis libera o seu aplicativo para ela.
2. Quem entra depende do tipo:
   - **Controlado:** só quem recebeu o acesso. O dono ou administrador da empresa o dá a cada pessoa, em **Membros**, ou a um grupo.
   - **Integrado:** ao liberar, o console pergunta quem pode entrar. **Todos os membros** vale também para quem chegar depois; com **Só quem eu escolher**, é como no controlado.

Quem não tiver isso volta para o seu sistema com `error=access_denied`. Mostre uma mensagem clara, como "Sua conta não tem acesso a este sistema. Fale com o administrador da sua empresa".

> O Aegis não tem cadastro aberto. As contas nascem de convite, da equipe do Aegis ou da [API `/v1`](#gerenciar-pessoas-pelo-seu-sistema-opcional).

### Passo 3: configurar a biblioteca

Use uma biblioteca OIDC pronta e mantida. Não escreva o protocolo à mão. Quase toda linguagem tem a sua; para PHP, Python, Java ou .NET, procure por "OpenID Connect client" e preencha com isto:

| Configuração            | Valor                                                |
| ----------------------- | ---------------------------------------------------- |
| Descoberta              | `{issuer}/.well-known/openid-configuration`          |
| Fluxo                   | Authorization Code com **PKCE `S256`** (obrigatório) |
| Escopos                 | `openid profile email`                               |
| Autenticação do cliente | `client_secret_basic` ou `client_secret_post`        |
| Assinatura dos tokens   | `RS256`, com as chaves de `{issuer}/jwks.json`       |

Os exemplos deste manual são em TypeScript, com [`openid-client`](https://www.npmjs.com/package/openid-client). Este arquivo serve aos dois tipos:

```ts title=aegis.ts
import * as oidc from "openid-client";

const issuer = new URL(process.env.AEGIS_ISSUER!);
const redirectUri = process.env.AEGIS_REDIRECT_URI!;

export const config = await oidc.discovery(
  issuer,
  process.env.AEGIS_CLIENT_ID!,
  process.env.AEGIS_CLIENT_SECRET!,
  undefined,
  // só para desenvolver com o Aegis em http://localhost
  issuer.protocol === "http:" ? { execute: [oidc.allowInsecureRequests] } : undefined,
);

/** Guarde isto na sessão do navegador (no servidor) até a pessoa voltar. */
export type Ida = { verifier: string; state: string; nonce: string };

/** Para onde mandar a pessoa, e o que guardar. `extra`: parâmetros como { prompt: "login" }. */
export async function ida(extra: Record<string, string> = {}): Promise<{ url: string; guardar: Ida }> {
  const guardar = {
    verifier: oidc.randomPKCECodeVerifier(),
    state: oidc.randomState(),
    nonce: oidc.randomNonce(),
  };
  const url = oidc.buildAuthorizationUrl(config, {
    redirect_uri: redirectUri,
    scope: "openid profile email",
    state: guardar.state,
    nonce: guardar.nonce,
    code_challenge: await oidc.calculatePKCECodeChallenge(guardar.verifier),
    code_challenge_method: "S256",
    ...extra,
  });
  return { url: url.href, guardar };
}

/** Na URL de retorno: confere state, emissor, assinatura e nonce, e troca o code pelos tokens. */
export async function volta(urlRecebida: URL, guardado: Ida) {
  const tokens = await oidc.authorizationCodeGrant(config, urlRecebida, {
    pkceCodeVerifier: guardado.verifier,
    expectedState: guardado.state,
    expectedNonce: guardado.nonce,
    idTokenExpected: true,
  });
  return { tokens, pessoa: tokens.claims()! };
}
```

`volta` lança um erro quando algo não confere. Quando a pessoa não tem acesso, o erro traz `error === "access_denied"`.

Cada `Ida` serve para **um** retorno: apague-a da sessão assim que usar.

O que vem em `pessoa`:

| Campo                            | O que é                                                                                                     |
| -------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| `sub`                            | A pessoa. Guarde este                                                                                       |
| `name`, `email`                  | Para mostrar na tela. O e-mail pode mudar e até passar para outra pessoa                                    |
| `picture`                        | O link da foto, para usar num `<img>`. Só vem se houver foto, e muda quando ela muda: atualize a cada login |
| `email_verified`                 | `true` se a pessoa já abriu um link que o Aegis mandou para esse e-mail                                     |
| `org_id`, `org_slug`, `org_role` | A organização, e o papel dela **na organização** (`OWNER`, `ADMIN`, `MEMBER`)                               |
| `sid`                            | A sessão dela no Aegis. Guarde na sua sessão: o aviso de saída usa                                          |
| `auth_time`                      | Quando ela se autenticou, em segundos. Guarde na sessão                                                     |
| `acr`                            | A força do login: `urn:aegis:acr:password`, `urn:aegis:acr:mfa` ou `urn:aegis:acr:phr` (chave de acesso)    |

## Controlado pelo Aegis

O seu sistema não tem tela de cadastro, de senha nem de permissões. Você define **quais permissões existem**, e o Aegis diz quem tem cada uma.

### 1. Definir papéis e permissões

No console, em **Aplicativos → o seu**, crie as permissões como `recurso:ação` (por exemplo `pedidos:ler` e `pedidos:aprovar`) e os papéis que as juntam (por exemplo `vendedor` e `gerente`). No token elas chegam com o slug na frente: `vendas:pedidos:aprovar`.

O dono da empresa dá os papéis às pessoas. Os papéis marcados como delegáveis também podem ser dados pelos administradores.

### 2. Abrir a sessão

As permissões vêm no **access token**. Confira a assinatura e o `aud` antes de confiar nele:

```ts title=controlado.ts
import { createRemoteJWKSet, jwtVerify } from "jose";
import { type Ida, volta } from "./aegis";

const issuer = process.env.AEGIS_ISSUER!;
const chaves = createRemoteJWKSet(new URL(`${issuer}/jwks.json`));

export type Sessao = {
  sub: string;
  nome: string;
  orgId: string;
  papeis: string[];
  permissoes: string[];
  authTime: number;
  idToken: string;
  refreshToken?: string;
};

export async function lerAccessToken(token: string) {
  const { payload, protectedHeader } = await jwtVerify(token, chaves, {
    issuer,
    audience: process.env.AEGIS_CLIENT_ID!, // um token feito para outro app não vale aqui
    algorithms: ["RS256"],
  });
  if (protectedHeader.typ !== "at+jwt") throw new Error("não é um access token");
  return payload as { sub: string; org_id: string; roles: string[]; permissions: string[]; auth_time: number };
}

export async function abrirSessao(urlRecebida: URL, guardado: Ida): Promise<Sessao> {
  const { tokens, pessoa } = await volta(urlRecebida, guardado);
  const acesso = await lerAccessToken(tokens.access_token);
  return {
    sub: acesso.sub,
    nome: String(pessoa.name),
    orgId: acesso.org_id,
    papeis: acesso.roles,
    permissoes: acesso.permissions,
    authTime: acesso.auth_time,
    idToken: tokens.id_token!,
    refreshToken: tokens.refresh_token,
  };
}

/** Não existe curinga: `vendas:pedidos` não inclui `vendas:pedidos:aprovar`. */
export const pode = (s: Sessao, permissao: string) => s.permissoes.includes(permissao);
```

Duas regras:

- **Separe os dados por `org_id`.** Toda consulta filtra pela organização da sessão. A mesma pessoa pode voltar amanhã por outra empresa.
- **Confira a permissão no servidor**, a cada ação. Esconder o botão não basta.

### 3. Acompanhar as mudanças

O que está na sessão envelhece. Se alguém perder um papel, o seu sistema só descobre de um destes jeitos:

- **[Avisos do Aegis](#saber-na-hora-quando-um-acesso-muda)** (recomendado): chegam em segundos.
- **Renovar o token:** peça também o escopo `offline_access` e troque o `refresh_token` a cada poucos minutos. A resposta traz as permissões atuais e um `refresh_token` **novo**, que substitui o anterior. Nunca use o mesmo duas vezes nem em paralelo: o Aegis trata como roubo e encerra tudo. Ele vence com 30 dias sem uso e, em qualquer caso, 90 dias depois do login. Se a resposta for `invalid_grant`, mande a pessoa entrar de novo.

## Integrado ao Aegis

É o caso de quem tem o próprio cadastro e as próprias permissões. O Aegis responde a **uma pergunta só: quem é esta pessoa?** Todo o resto continua como está.

Não há papéis nem permissões no Aegis: `roles` e `permissions` chegam vazios, e você pode ignorar o access token.

```mermaid
flowchart TD
  A[Pessoa volta do Aegis com o sub] --> B{Existe vínculo<br/>com este sub?}
  B -- sim --> C{Usuário ativo<br/>no seu sistema?}
  C -- sim --> D[Abre a sessão, com as<br/>permissões do seu sistema]
  C -- não --> E[Recusa]
  B -- não --> F{Existe um usuário<br/>com este e-mail?}
  F -- sim --> G[Pede a senha do seu sistema<br/>uma vez e cria o vínculo]
  F -- não --> H[Cria o usuário sem<br/>privilégios, já vinculado]
  G --> D
  H --> D
```

### 1. Uma tabela de vínculos

Não mexa na sua tabela de usuários. Crie uma ao lado (exemplo em PostgreSQL):

```sql
CREATE TABLE identidades_externas (
  provedor    text        NOT NULL,  -- o issuer do Aegis
  sub         text        NOT NULL,  -- a pessoa no Aegis
  usuario_id  bigint      NOT NULL REFERENCES usuarios (id) ON DELETE CASCADE,
  email       text,                  -- só para mostrar na tela
  criado_em   timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (provedor, sub),       -- uma conta do Aegis abre um usuário só
  UNIQUE (provedor, usuario_id)      -- e um usuário tem uma conta do Aegis só
);
```

As duas restrições são importantes: elas impedem vínculos duplicados mesmo com dois cliques ao mesmo tempo.

### 2. Como criar o vínculo

> [!WARNING]
> **Nunca vincule só porque o e-mail é igual.** Quem conseguisse uma conta no Aegis com o e-mail de outra pessoa entraria no usuário dela, com todas as permissões. Para vincular, a pessoa precisa provar que é dona **dos dois lados**.

Há dois caminhos seguros, e o ideal é oferecer os dois:

- **Pelo perfil.** A pessoa já está logada no seu sistema e clica em "Conectar o Aegis". É o mais simples.
- **No primeiro login pelo Aegis.** O e-mail bate com um usuário seu. Você pede a senha **do seu sistema**, uma única vez, e cria o vínculo. Se esse usuário não tem senha, mande um link de confirmação para o e-mail **do seu cadastro**.

Para muitos usuários, você também pode gravar os vínculos em lote, se a equipe do Aegis lhe passar os pares de `sub` e pessoa.

### 3. Quem ainda não tem usuário

No primeiro login, se não houver vínculo nem usuário com o mesmo e-mail, crie o usuário na hora:

- **Sem privilégios.** Quem dá as permissões é um administrador do seu sistema.
- **Junto com o vínculo, na mesma transação.** Senão, uma falha no meio deixa um usuário que ninguém consegue abrir.
- **Sem senha.** Ele entra pelo Aegis. Se quiser uma senha do seu sistema, a pessoa a cria depois, já logada.
- **Com o e-mail único no seu banco**, sem diferenciar maiúsculas. Se dois logins chegarem juntos, só um cria.

O `email_verified` diz se o e-mail foi confirmado no Aegis. Se for `false`, confirme-o você antes de mandar dados para ele.

### 4. O código

A regra inteira cabe numa função. Ela não sabe nada do Aegis além do `sub`, e o seu RBAC nem aparece:

```ts title=integrado.ts
import type { IDToken } from "openid-client";

export type Usuario = { id: string; email: string; ativo: boolean };

/** O que você implementa com o seu banco. */
export interface Banco {
  usuarioPorVinculo(provedor: string, sub: string): Promise<Usuario | null>;
  usuarioPorId(id: string): Promise<Usuario | null>;
  usuarioPorEmail(email: string): Promise<Usuario | null>;
  /** INSERT ... ON CONFLICT DO NOTHING. false: um dos dois lados já tinha outro vínculo. */
  vincular(v: { provedor: string; sub: string; usuarioId: string; email: string | null }): Promise<boolean>;
  /** Cria o usuário, sem privilégios nem senha, e o vínculo, numa transação. null: o e-mail ou o `sub` acabou de ser usado. */
  criarVinculado(v: { provedor: string; sub: string; email: string; nome: string }): Promise<Usuario | null>;
}

export type Resultado =
  | { tipo: "entrou"; usuario: Usuario }
  /** peça a senha do seu sistema e chame `confirmarVinculo` */
  | { tipo: "confirmar_senha"; usuario: Usuario }
  | { tipo: "recusado"; motivo: "sem_email" | "inativo" | "ja_vinculado" | "tente_de_novo" };

/**
 * A pessoa voltou do Aegis. `conectarA`: o usuário logado que clicou em "Conectar o Aegis", ou null num login comum.
 * Guarde esse id junto com a `Ida`, no servidor; nunca o receba pela URL.
 */
export async function aoVoltar(banco: Banco, pessoa: IDToken, conectarA: string | null): Promise<Resultado> {
  const dono = await banco.usuarioPorVinculo(pessoa.iss, pessoa.sub);
  if (conectarA) {
    if (dono && dono.id !== conectarA) return { tipo: "recusado", motivo: "ja_vinculado" };
    return dono ? entrar(dono) : confirmarVinculo(banco, pessoa, conectarA);
  }
  if (dono) return entrar(dono);
  const email = typeof pessoa.email === "string" ? pessoa.email.toLowerCase() : null;
  if (!email) return { tipo: "recusado", motivo: "sem_email" };
  const usuario = await banco.usuarioPorEmail(email);
  if (!usuario) {
    const novo = await banco.criarVinculado({ provedor: pessoa.iss, sub: pessoa.sub, email, nome: String(pessoa.name ?? email) });
    return novo ? entrar(novo) : { tipo: "recusado", motivo: "tente_de_novo" }; // outro login chegou junto
  }
  if (!usuario.ativo) return { tipo: "recusado", motivo: "inativo" };
  return { tipo: "confirmar_senha", usuario };
}

/** Só depois de a pessoa provar que o usuário é dela: já logada, ou com a senha certa. */
export async function confirmarVinculo(banco: Banco, pessoa: IDToken, usuarioId: string): Promise<Resultado> {
  const usuario = await banco.usuarioPorId(usuarioId);
  if (!usuario?.ativo) return { tipo: "recusado", motivo: "inativo" };
  const email = typeof pessoa.email === "string" ? pessoa.email : null;
  const novo = await banco.vincular({ provedor: pessoa.iss, sub: pessoa.sub, usuarioId, email });
  return novo ? { tipo: "entrou", usuario } : { tipo: "recusado", motivo: "ja_vinculado" };
}

/** O vínculo diz quem é. Quem decide se entra continua sendo o seu sistema. */
const entrar = (usuario: Usuario): Resultado => (usuario.ativo ? { tipo: "entrou", usuario } : { tipo: "recusado", motivo: "inativo" });
```

E as rotas, em pseudocódigo. Troque `sessao` pelo que o seu framework oferece:

```
GET /auth/aegis                     botão "Entrar com o Aegis"
    { url, guardar } = ida()
    sessao.aegis = { guardar, conectarA: null }
    redireciona para url

POST /perfil/conectar-aegis         exige login e proteção CSRF
    { url, guardar } = ida({ prompt: "login" })
    sessao.aegis = { guardar, conectarA: usuario logado }
    redireciona para url

GET /auth/aegis/callback
    pendente = sessao.aegis;  apaga sessao.aegis
    { pessoa } = volta(url atual, pendente.guardar)
    se pendente.conectarA: confere que ainda é o usuário logado
    r = aoVoltar(banco, pessoa, pendente.conectarA)
    "entrou"           gera um id de sessão novo e abre a sessão de r.usuario
    "confirmar_senha"  sessao.vinculo = { pessoa, usuarioId: r.usuario.id, até: agora + 10 min }
                       mostra a tela de senha
    "recusado"         mostra o motivo

POST /auth/aegis/confirmar          a tela de senha
    confere a senha de sessao.vinculo.usuarioId, com o mesmo limite de tentativas do seu login
    confirmarVinculo(banco, pessoa, usuarioId);  apaga sessao.vinculo;  abre a sessão
```

Guarde na sessão, além do usuário: o `sub`, o `sid`, o `org_id`, o `auth_time` e que ela foi aberta pelo Aegis. Você vai precisar disso para os avisos.

### 5. Decisões que são suas

- **A senha antiga continua valendo?** Por padrão, sim: a pessoa entra dos dois jeitos. Mas atenção: quem for **desligado no Aegis ainda entra pela senha do seu sistema**. Se a empresa quer um controle só, desative a senha de quem já tem vínculo e mantenha um administrador local para emergências.
- **Criar o usuário no primeiro login?** O exemplo cria. Com **Todos os membros** no Aegis, isso vale para qualquer pessoa da empresa. Se só deve entrar quem você já cadastrou, recuse no lugar de chamar `criarVinculado`.
- **Seu sistema atende várias empresas?** Guarde o `org_id` do Aegis no cadastro de cada empresa sua e confira que a pessoa entrou pela organização certa. Para fixar a empresa, envie `ida({ org: "slug-da-empresa" })`. Sem isso, quem está em várias escolhe numa tela do Aegis.
- **Seu sistema tem segundo fator próprio?** Você pode dispensá-lo quando o `acr` for `urn:aegis:acr:mfa` ou `urn:aegis:acr:phr`. Com `urn:aegis:acr:password`, continue pedindo.
- **Desconectar.** Ofereça no perfil, mas só se a pessoa tiver outra forma de entrar.

## Saber na hora quando um acesso muda

A sessão é sua, então suspender alguém no Aegis **não derruba** quem já está dentro do seu sistema. Para isso existem os avisos (webhooks), que valem para os dois tipos de aplicativo.

A equipe do Aegis cadastra o endereço em **Aplicativos → o seu → Avisos ao aplicativo** e lhe entrega um segredo `whsec_...`. Em produção, o endereço precisa ser `https`.

| Aviso             | Quando                                         | O que fazer                                                                                              |
| ----------------- | ---------------------------------------------- | -------------------------------------------------------------------------------------------------------- |
| `member.updated`  | O acesso ou os papéis da pessoa mudaram        | `access: false`: encerre as sessões dela nessa organização. Controlado: guarde `roles`                   |
| `org.updated`     | A empresa foi suspensa, reaberta ou renomeada  | `access: false`: encerre as sessões da empresa                                                           |
| `user.signed_out` | A senha ou o segundo fator dela foi redefinido | Encerre as sessões com `auth_time` **menor** que `before`                                                |
| `user.deleted`    | A conta foi excluída do Aegis, de vez          | Encerre as sessões, remova o vínculo e apague ou anonimize os dados pessoais que você não precisa manter |
| `ping`            | Teste pelo console                             | Responda `204`                                                                                           |

Os avisos seguem o padrão [Standard Webhooks](https://www.standardwebhooks.com/), que tem biblioteca pronta em várias linguagens:

```ts title=avisos.ts
import { Webhook } from "standardwebhooks";

/** Uma sessão aberta pelo Aegis, como você a guardou. */
export type SessaoAegis = { id: string; sub: string; orgId: string; authTime: number };

/** `corpo`: o texto exatamente como chegou, antes de qualquer JSON.parse. Lança um erro se a assinatura não confere. */
export function sessoesParaEncerrar(corpo: string, headers: Record<string, string>, sessoes: SessaoAegis[]): string[] {
  const aviso = new Webhook(process.env.AEGIS_WEBHOOK_SECRET!).verify(corpo, headers) as {
    type: string;
    data: { user_id?: string; org_id?: string; access?: boolean; before?: number };
  };
  const { user_id, org_id, access, before } = aviso.data;
  const atinge = (s: SessaoAegis) => {
    if (aviso.type === "member.updated") return !access && s.sub === user_id && s.orgId === org_id;
    if (aviso.type === "org.updated") return !access && s.orgId === org_id;
    if (aviso.type === "user.deleted") return s.sub === user_id;
    if (aviso.type === "user.signed_out") return s.sub === user_id && s.authTime < before!;
    return false;
  };
  return sessoes.filter(atinge).map((s) => s.id);
}
```

- Responda com `2xx` em até 10 segundos. Qualquer outra resposta faz o Aegis tentar de novo, por cerca de dois dias.
- O mesmo aviso pode chegar duas vezes. Como ele traz o estado atual, e não a mudança, repetir não faz mal.
- Com `access: false` vem também o `reason`, que separa dois casos:
  - **`not_authorized`**: a pessoa segue ativa na empresa, só perdeu o acesso ao **seu** aplicativo.
  - **`inactive`**: a conta, a participação na empresa ou a própria empresa foi suspensa ou excluída.
- Na exclusão da conta chegam dois avisos: `member.updated` com `inactive` e `user.deleted`.
- Quando a empresa inteira perde o acesso, chega um `org.updated` só, e não um aviso por pessoa.
- Mudança de nome ou e-mail não gera aviso. Você recebe os dados novos no próximo login.

### Integrado: desativar também o usuário local

Encerrar as sessões do Aegis não impede a pessoa de entrar com a senha do **seu** sistema. Se quem é desligado no Aegis deve sair do seu sistema também, desative o usuário quando o `reason` for `inactive`. Com `not_authorized`, só encerre as sessões: a pessoa continua na empresa.

O `inactive` vale para **uma** empresa, e a mesma pessoa pode estar ativa em outra. Por isso, guarde a situação por empresa e só desative o usuário quando não sobrar nenhuma ativa:

```sql title=vinculos.sql
CREATE TABLE vinculos_empresas (
  provedor  text    NOT NULL,
  sub       text    NOT NULL,
  org_id    text    NOT NULL,
  ativo     boolean NOT NULL,
  PRIMARY KEY (provedor, sub, org_id),
  FOREIGN KEY (provedor, sub) REFERENCES identidades_externas ON DELETE CASCADE
);
ALTER TABLE usuarios ADD COLUMN desativado_pelo_aegis boolean NOT NULL DEFAULT false;
```

A cada `member.updated`, e também quando a pessoa volta do login (com `ativo` verdadeiro, **antes** de chamar `aoVoltar`), rode os três comandos na mesma transação:

```sql title=situacao.sql
-- $1 issuer, $2 sub, $3 org_id, $4 ativo: falso só quando reason = 'inactive'
INSERT INTO vinculos_empresas (provedor, sub, org_id, ativo)
SELECT provedor, sub, $3, $4 FROM identidades_externas WHERE provedor = $1 AND sub = $2
ON CONFLICT (provedor, sub, org_id) DO UPDATE SET ativo = EXCLUDED.ativo;

-- $1 issuer, $2 sub: nenhuma empresa ativa, desativa
UPDATE usuarios SET ativo = false, desativado_pelo_aegis = true
 WHERE ativo
   AND id = (SELECT usuario_id FROM identidades_externas WHERE provedor = $1 AND sub = $2)
   AND NOT EXISTS (SELECT 1 FROM vinculos_empresas WHERE provedor = $1 AND sub = $2 AND ativo);

-- $1 issuer, $2 sub: voltou a ter uma. Só reativa quem foi desativado por um aviso, e não quem você bloqueou
UPDATE usuarios SET ativo = true, desativado_pelo_aegis = false
 WHERE desativado_pelo_aegis
   AND id = (SELECT usuario_id FROM identidades_externas WHERE provedor = $1 AND sub = $2)
   AND EXISTS (SELECT 1 FROM vinculos_empresas WHERE provedor = $1 AND sub = $2 AND ativo);
```

No `org.updated`, bloqueie a empresa no seu cadastro, e não cada pessoa dela. Senão, ao reabrir a empresa, você reativaria também quem estava suspenso individualmente.

Não apague o usuário com `access: false`, porque pode ser temporário. Com `user.deleted`, sim, não há volta: se a pessoa for cadastrada de novo no Aegis, ela terá outro `sub`. Antes de remover o vínculo, desative o usuário, ou ele volta a depender só da senha do seu sistema.

## Sair

Seu sistema tem **um** botão de sair. O que ele faz depende do tipo:

- **Integrado:** apague a sua sessão, e só. A pessoa segue conectada no Aegis, e o próximo login pode nem pedir a senha.
- **Controlado:** sai de tudo. Apague a sua sessão e redirecione para

  ```
  {issuer}/logout?id_token_hint=<id_token>&post_logout_redirect_uri=<a URL pós-logout cadastrada>
  ```

  Para isso, guarde o `id_token` na sessão. O Aegis encerra a sessão dele e avisa os outros sistemas em que a pessoa entrou.

> **Computador compartilhado:** no integrado, sair do seu sistema não sai do Aegis. Quem usa um computador de todos precisa sair também pelo Aegis.

### Receber o aviso de saída

Quando a pessoa sai do Aegis, ou de um aplicativo controlado, o Aegis chama o seu **aviso de saída**. Vale para os dois tipos. É um `POST` de formulário com um campo, `logout_token`, no padrão [OpenID Connect Back-Channel Logout](https://openid.net/specs/openid-connect-backchannel-1_0.html).

```ts title=saida.ts
import { createRemoteJWKSet, jwtVerify } from "jose";

const issuer = process.env.AEGIS_ISSUER!;
const chaves = createRemoteJWKSet(new URL(`${issuer}/jwks.json`));
const EVENTO = "http://schemas.openid.net/event/backchannel-logout";

/** Devolve o `sid` das sessões a encerrar. Lança um erro se o aviso não veio do Aegis. */
export async function sessaoEncerrada(logoutToken: string): Promise<string> {
  const { payload } = await jwtVerify(logoutToken, chaves, {
    issuer,
    audience: process.env.AEGIS_CLIENT_ID!,
    algorithms: ["RS256"],
    typ: "logout+jwt",
    requiredClaims: ["exp", "sid", "events"],
  });
  if (!(payload.events as Record<string, unknown>)[EVENTO] || "nonce" in payload) throw new Error("não é um aviso de saída");
  return payload.sid as string;
}
```

- Encerre todas as sessões com esse `sid` e responda `200`, mesmo se não houver nenhuma. Se o token não for válido, responda `400`.
- Quem entrou com a senha do **seu** sistema não tem `sid` e continua conectado.
- Responda em até 10 segundos. Se falhar, o Aegis tenta de novo por cerca de dois dias.

## Confirmar a identidade antes de algo sensível

Antes de excluir uma conta ou mudar dados de pagamento, mande a pessoa de novo para o Aegis com `ida({ prompt: "login" })`. Na volta, confira **as duas coisas**: o `sub` é o mesmo da sessão, e o `auth_time` é posterior ao pedido. O parâmetro passa pelo navegador e pode ser removido; o token, não.

## Gerenciar pessoas pelo seu sistema (opcional)

Se o seu sistema cria empresas e usuários, ele pode fazer isso no Aegis também, pela API `/v1`, sem ninguém abrir o console. A equipe do Aegis liga a opção "Gerenciar empresas e usuários" no seu aplicativo, que precisa ser confidencial. A API fica em `https://api.aegis.example.com/v1`, e o token dela sai do endereço de login (`/token`). O endereço antigo, `https://auth.aegis.example.com/v1`, continua funcionando. Os detalhes estão no [guia de integração](integration-guide.md#7-manage-organizations-and-people-from-your-server).

A empresa também pode dar acesso por **grupos de acesso** (Suporte, Comercial). O token já traz a soma dos papéis, sem nada a mudar no login. Só muda para quem usa a `/v1`:

- quem entra por um grupo aparece na lista de pessoas, com os papéis do grupo;
- trocar os papéis deixando de fora um que o grupo dá, ou remover essa pessoa, responde `409`;
- para parar a pessoa só no seu sistema, use `active: false`, que vale mesmo com o grupo.

No integrado, não envie `roles`: a API dá só o acesso, e as permissões continuam no seu sistema.

## Testar antes de publicar

Para desenvolver, use um Aegis local. Com o [Bun](https://bun.sh) e o Docker instalados, na raiz do repositório:

```bash
bun install
docker compose -f docker-compose.dev.yml up -d
bun quickstart
```

Ele sobe em `http://localhost:3000` e mostra a senha do `root`. Cadastre o seu aplicativo com uma URL de retorno `http://localhost:...`. Há também um produto de exemplo, controlado, com tela de equipe e avisos: `bun run demo`.

Confira estes casos:

- [ ] Login com uma conta que tem acesso.
- [ ] Login com uma conta **sem** acesso: aparece uma mensagem clara, e não um erro.
- [ ] Abrir a URL de retorno direto, ou recarregá-la: nada quebra e ninguém entra.
- [ ] Suspender a pessoa no Aegis: a sessão dela cai em segundos.
- [ ] Redefinir a senha dela no Aegis: a sessão antiga cai, e a nova continua.
- [ ] **Controlado:** tirar um papel muda o que a pessoa vê.
- [ ] **Controlado:** entrar por outra organização não mostra dados da primeira.
- [ ] **Integrado:** pessoa nova: o usuário nasce sem privilégios, e o segundo login abre o mesmo usuário.
- [ ] **Integrado:** e-mail igual, mas sem vínculo: pede a senha do seu sistema.
- [ ] **Integrado:** usuário desativado no seu sistema não entra, mesmo com o Aegis dizendo que sim.
- [ ] **Integrado:** tirar só o acesso ao aplicativo (`not_authorized`) encerra a sessão e mantém o usuário ativo.
- [ ] **Integrado:** conectar uma conta do Aegis que já é de outro usuário é recusado.

## Problemas comuns

| Sintoma                                          | Causa provável                                                                                              |
| ------------------------------------------------ | ----------------------------------------------------------------------------------------------------------- |
| "Aplicativo ou endereço de retorno desconhecido" | `client_id` errado, aplicativo suspenso, ou a URL de retorno não é idêntica à cadastrada                    |
| `access_denied`                                  | A empresa não tem o aplicativo, ou a pessoa não tem acesso a ele (passo 2)                                  |
| `invalid_request` falando de PKCE                | A biblioteca não está enviando PKCE `S256`                                                                  |
| `invalid_client`                                 | `client_secret` errado, ou trocado no console                                                               |
| `invalid_grant` ao trocar o `code`               | O `code` vale 60 segundos e uma vez só. Também acontece se a URL de retorno ou o verificador PKCE for outro |
| `state` ou `nonce` não confere                   | A sessão se perdeu entre a ida e a volta. O cookie da sessão precisa ser `SameSite=Lax`, e não `Strict`     |
| Assinatura do aviso não confere                  | O corpo foi interpretado antes da verificação. Use o texto exato que chegou                                 |

## Regras de segurança

1. Reconheça a pessoa pelo par `iss` e `sub`. Nunca pelo e-mail.
2. O `client_secret` e o segredo dos avisos ficam no servidor, fora do código e do navegador.
3. Guarde `state`, `nonce` e o verificador PKCE na sessão do servidor, e use cada um uma vez.
4. Gere um id de sessão novo depois de cada login.
5. Use `https` em produção, com cookies `HttpOnly`, `Secure` e `SameSite=Lax`.
6. Não guarde tokens no `localStorage`.
