# @pvx/aegis

[English](#english) | [Português](#português)

## English

SDK of Aegis, Phonevox's identity server, for your application's server:

- **Sign-in** with OIDC (Authorization Code + PKCE) and token verification.
- **Organizations and people** of your application, managed from your server.
- **Webhooks** with a verified signature, to know at once that access changed.

Requires Node 20 or newer, or Bun. ESM only, types included. **Do not use it in a browser**: it would expose the `clientSecret`.

```sh
npm install @pvx/aegis
```

### Before you start

Ask whoever manages Aegis to register your application. You need:

| Value          | What it is                                                     |
| -------------- | -------------------------------------------------------------- |
| `issuer`       | The address of Aegis, such as `https://auth.example.com`       |
| `clientId`     | The identifier of your application                             |
| `clientSecret` | The secret, shown only once. Required to manage organizations  |
| `redirectUri`  | The sign-in return route on your server, exactly as registered |

### Sign-in

```ts
import { can, createAegis } from "@pvx/aegis";

const aegis = createAegis({
  issuer: "https://auth.example.com",
  clientId: process.env.AEGIS_CLIENT_ID!,
  clientSecret: process.env.AEGIS_CLIENT_SECRET,
  redirectUri: "https://app.example.com/callback",
});
```

**1. Send the person to Aegis.** Keep `saved` in their session, on the server, and redirect to `url`:

```ts
const { url, ...saved } = aegis.authorizeUrl();
```

**2. Receive the person back** on the `redirectUri` route, with the `saved` of the same session. Use each `saved` only once:

```ts
const params = new URL(req.url).searchParams;
const tokens = await aegis.handleCallback(params, saved);
const claims = await aegis.verifyAccessToken(tokens.access_token);
```

Both calls throw when something does not match: `state`, issuer, `nonce`, signature, application or expiry.

**3. Create your own session** from `claims`:

| Field                            | What it is                                                                      |
| -------------------------------- | ------------------------------------------------------------------------------- |
| `sub`                            | The person's id, the same in every organization                                 |
| `org_id`, `org_slug`, `org_role` | The organization they signed in to, and their role in it                        |
| `roles`                          | Their roles in your application                                                 |
| `permissions`                    | Their permissions in your application                                           |
| `auth_time`                      | When they signed in, in seconds. Keep it: the `user.signed_out` webhook uses it |

**4. Check permissions.** Aegis informs, your application decides:

```ts
if (!can(claims, "my-app:orders:read")) throw new Error("not allowed");
```

#### Refresh the tokens

The access token lasts 5 minutes by default. Roles and permissions only change in a new token:

```ts
const renewed = await aegis.refresh(tokens.refresh_token!);
```

Store the new `refresh_token` and discard the old one. Run one refresh at a time per session: using the same token twice counts as theft, and the person has to sign in again. The same happens after 30 days without a refresh, and always 90 days after the sign-in.

#### Confirm who it is before something sensitive

```ts
const confirm = aegis.authorizeUrl({ maxAge: 0 }); // always asks for the sign-in again
```

Keep the returned `authAfter` too: with it, `handleCallback` refuses an old sign-in. Then compare `sub` with the person who was in the session, because they may have confirmed with another account.

#### Sign out

```ts
const logout = aegis.logoutUrl(tokens.id_token!, "https://app.example.com/");
```

End your own session and redirect to `logout`. The return address must be registered too.

This leaves everything, so it is for applications controlled by Aegis. An integrated one only ends its own session.

When the person leaves Aegis, it calls the "Aviso de saída" address of your application. Keep the `sid` claim in your session, end every session that has it, and answer `200` even when there is none:

```ts
const form = await req.formData();
const { sid } = await aegis.verifyLogoutToken(String(form.get("logout_token")));
```

### Organizations and people

Needs the "Gerenciar empresas e usuários" option switched on in the application's page, in Aegis.

```ts
import { AegisApiError, createProvisioning } from "@pvx/aegis";

const api = createProvisioning({
  issuer: "https://auth.example.com",
  apiUrl: "https://api.aegis.example.com", // only if the API has its own address
  clientId: process.env.AEGIS_CLIENT_ID!,
  clientSecret: process.env.AEGIS_CLIENT_SECRET!,
});

try {
  const org = await api.createOrg({ name: "ACME", external_ref: "customer-42" });
  const added = await api.addMember(
    org.id,
    { email: "john@acme.com", name: "John", roles: ["agent"], delivery: "email" },
    { as: claims.sub }, // who asked, for the audit in Aegis
  );
  console.log(added.status); // "created", "invited" or "member"
} catch (e) {
  if (e instanceof AegisApiError) console.error(e.status, e.code, e.message);
  else throw e;
}
```

- `external_ref` is the company's id in your system. Repeating the call with the same value does not create another one.
- With `delivery: "link"`, Aegis sends no email: the link comes in `added.link` for you to deliver.
- `roles` is optional. Leave it out if your application is integrated: it keeps its own permissions, and Aegis ignores roles.

| Method                                             | What it does                                            |
| -------------------------------------------------- | ------------------------------------------------------- |
| `orgs(filters?)`, `org(id)`                        | Lists or gets organizations                             |
| `createOrg(data)`, `updateOrg(id, data)`           | Creates, renames, closes or reopens                     |
| `members(orgId, filters?)`                         | Lists the people                                        |
| `addMember(orgId, data)`                           | Adds or invites a person                                |
| `updateMember(orgId, userId, data)`                | Changes roles, suspends or reactivates (`active`)       |
| `removeMember(orgId, userId)`                      | Removes the person from the organization                |
| `activationLink(orgId, userId, "email" \| "link")` | Makes another activation link, while none has been used |

Lists come in pages: `{ items, next_cursor, total }`. For the next one, pass `cursor: next_cursor`. Methods that change something accept `{ as }` at the end.

### Webhooks

Your application's session stays open when someone loses access in Aegis. The webhook tells you within seconds:

```ts
import { verifyWebhook } from "@pvx/aegis";

export async function webhook(req: Request) {
  let event: ReturnType<typeof verifyWebhook>;
  try {
    event = verifyWebhook(process.env.AEGIS_WEBHOOK_SECRET!, req.headers, await req.text());
  } catch {
    return new Response("invalid signature", { status: 400 });
  }
  if (event.type === "member.updated" && !event.data.access) {
    // end the sessions of event.data.user_id in event.data.org_id
  }
  return new Response(null, { status: 204 });
}
```

| Event             | What to do                                                                                     |
| ----------------- | ---------------------------------------------------------------------------------------------- |
| `member.updated`  | With `access: false`, end the person's sessions in the organization. Otherwise, update `roles` |
| `org.updated`     | With `access: false`, close the organization in your application                               |
| `user.signed_out` | End the person's sessions whose `auth_time` is lower than `before`                             |
| `user.deleted`    | Erase or anonymize what you keep about the person                                              |
| `ping`            | Nothing, it is only a test                                                                     |

- Pass the body **as it arrived**, before any `JSON.parse`: the signature covers the original text.
- `headers` is a standard [`Headers`](https://developer.mozilla.org/docs/Web/API/Headers). In Express and Fastify, build one with the three headers `webhook-id`, `webhook-timestamp` and `webhook-signature`.
- Answer `2xx` within 10 seconds. Otherwise, Aegis tries again for about two days.

## Português

SDK do Aegis, o servidor de identidade da Phonevox, para o servidor do seu aplicativo:

- **Login** com OIDC (Authorization Code + PKCE) e verificação dos tokens.
- **Organizações e pessoas** do seu aplicativo, gerenciadas pelo seu servidor.
- **Webhooks** com assinatura conferida, para saber na hora que um acesso mudou.

Requer Node 20 ou mais novo, ou Bun. Só ESM, com os tipos incluídos. **Não use no navegador**: o `clientSecret` ficaria exposto.

```sh
npm install @pvx/aegis
```

### Antes de começar

Peça a quem administra o Aegis para cadastrar o seu aplicativo. Você precisa de:

| Valor          | O que é                                                                         |
| -------------- | ------------------------------------------------------------------------------- |
| `issuer`       | O endereço do Aegis, como `https://auth.example.com`                            |
| `clientId`     | O identificador do seu aplicativo                                               |
| `clientSecret` | O segredo, mostrado uma única vez. Obrigatório para gerenciar organizações      |
| `redirectUri`  | A rota de retorno do login no seu servidor, igual à cadastrada, letra por letra |

### Login

```ts
import { can, createAegis } from "@pvx/aegis";

const aegis = createAegis({
  issuer: "https://auth.example.com",
  clientId: process.env.AEGIS_CLIENT_ID!,
  clientSecret: process.env.AEGIS_CLIENT_SECRET,
  redirectUri: "https://app.example.com/callback",
});
```

**1. Envie a pessoa para o Aegis.** Guarde `saved` na sessão dela, no servidor, e redirecione para `url`:

```ts
const { url, ...saved } = aegis.authorizeUrl();
```

**2. Receba a pessoa de volta** na rota do `redirectUri`, com o `saved` da mesma sessão. Use cada `saved` uma única vez:

```ts
const params = new URL(req.url).searchParams;
const tokens = await aegis.handleCallback(params, saved);
const claims = await aegis.verifyAccessToken(tokens.access_token);
```

As duas chamadas lançam um erro se algo não confere: `state`, emissor, `nonce`, assinatura, aplicativo ou validade.

**3. Crie a sua própria sessão** com o que veio em `claims`:

| Campo                            | O que é                                                                 |
| -------------------------------- | ----------------------------------------------------------------------- |
| `sub`                            | O id da pessoa, o mesmo em todas as organizações                        |
| `org_id`, `org_slug`, `org_role` | A organização em que ela entrou e o papel dela ali                      |
| `roles`                          | Os papéis dela no seu aplicativo                                        |
| `permissions`                    | As permissões dela no seu aplicativo                                    |
| `auth_time`                      | Quando ela entrou, em segundos. Guarde: o webhook `user.signed_out` usa |

**4. Confira as permissões.** O Aegis informa e o seu aplicativo decide:

```ts
if (!can(claims, "meu-app:pedidos:ler")) throw new Error("sem permissão");
```

#### Renovar os tokens

O access token dura 5 minutos por padrão. Papéis e permissões só mudam em um token novo:

```ts
const renewed = await aegis.refresh(tokens.refresh_token!);
```

Guarde o novo `refresh_token` e descarte o antigo. Faça uma renovação por vez em cada sessão: usar o mesmo token duas vezes conta como roubo, e a pessoa precisa entrar de novo. O mesmo acontece após 30 dias sem renovar e, em qualquer caso, 90 dias depois do login.

#### Confirmar quem é antes de algo sensível

```ts
const confirm = aegis.authorizeUrl({ maxAge: 0 }); // sempre pede o login de novo
```

Guarde também o `authAfter` devolvido: com ele, `handleCallback` recusa um login antigo. Depois, compare o `sub` com o da pessoa que estava na sessão, porque ela pode ter confirmado com outra conta.

#### Sair

```ts
const logout = aegis.logoutUrl(tokens.id_token!, "https://app.example.com/");
```

Encerre a sua sessão e redirecione para `logout`. O endereço de retorno também precisa estar cadastrado.

Isso sai de tudo, então é para aplicativos controlados pelo Aegis. Um integrado só encerra a própria sessão.

Quando a pessoa sai do Aegis, ele chama o endereço de "Aviso de saída" do seu aplicativo. Guarde o `sid` do token na sua sessão, encerre todas as que têm esse `sid` e responda `200` mesmo se não houver nenhuma:

```ts
const form = await req.formData();
const { sid } = await aegis.verifyLogoutToken(String(form.get("logout_token")));
```

### Organizações e pessoas

Precisa da opção "Gerenciar empresas e usuários" ligada na página do aplicativo, no Aegis.

```ts
import { AegisApiError, createProvisioning } from "@pvx/aegis";

const api = createProvisioning({
  issuer: "https://auth.example.com",
  apiUrl: "https://api.aegis.example.com", // só se a API tiver um endereço próprio
  clientId: process.env.AEGIS_CLIENT_ID!,
  clientSecret: process.env.AEGIS_CLIENT_SECRET!,
});

try {
  const org = await api.createOrg({ name: "ACME", external_ref: "cliente-42" });
  const added = await api.addMember(
    org.id,
    { email: "joao@acme.com", name: "João", roles: ["agente"], delivery: "email" },
    { as: claims.sub }, // quem pediu, para a auditoria do Aegis
  );
  console.log(added.status); // "created", "invited" ou "member"
} catch (e) {
  if (e instanceof AegisApiError) console.error(e.status, e.code, e.message);
  else throw e;
}
```

- `external_ref` é o id da empresa no seu sistema. Repetir a chamada com o mesmo valor não cria outra.
- Com `delivery: "link"`, o Aegis não envia o e-mail: o link vem em `added.link` para você entregar.
- `roles` é opcional. Se o seu aplicativo é integrado, não o envie: as permissões são suas, e o Aegis ignora os papéis.

| Método                                             | O que faz                                              |
| -------------------------------------------------- | ------------------------------------------------------ |
| `orgs(filtros?)`, `org(id)`                        | Lista ou busca organizações                            |
| `createOrg(dados)`, `updateOrg(id, dados)`         | Cria, renomeia, fecha ou reabre                        |
| `members(orgId, filtros?)`                         | Lista as pessoas                                       |
| `addMember(orgId, dados)`                          | Adiciona ou convida uma pessoa                         |
| `updateMember(orgId, userId, dados)`               | Troca os papéis, suspende ou reativa (`active`)        |
| `removeMember(orgId, userId)`                      | Remove a pessoa da organização                         |
| `activationLink(orgId, userId, "email" \| "link")` | Gera outro link de ativação, enquanto nenhum foi usado |

As listas vêm em páginas: `{ items, next_cursor, total }`. Para a próxima, passe `cursor: next_cursor`. Os métodos que alteram algo aceitam `{ as }` no fim.

### Webhooks

A sessão do seu aplicativo continua aberta quando alguém perde o acesso no Aegis. O webhook avisa em segundos:

```ts
import { verifyWebhook } from "@pvx/aegis";

export async function webhook(req: Request) {
  let event: ReturnType<typeof verifyWebhook>;
  try {
    event = verifyWebhook(process.env.AEGIS_WEBHOOK_SECRET!, req.headers, await req.text());
  } catch {
    return new Response("assinatura inválida", { status: 400 });
  }
  if (event.type === "member.updated" && !event.data.access) {
    // encerre as sessões de event.data.user_id em event.data.org_id
  }
  return new Response(null, { status: 204 });
}
```

| Evento            | O que fazer                                                                               |
| ----------------- | ----------------------------------------------------------------------------------------- |
| `member.updated`  | Com `access: false`, encerre as sessões da pessoa na organização. Senão, atualize `roles` |
| `org.updated`     | Com `access: false`, feche a organização no seu aplicativo                                |
| `user.signed_out` | Encerre as sessões da pessoa com `auth_time` menor que `before`                           |
| `user.deleted`    | Apague ou anonimize o que você guarda sobre a pessoa                                      |
| `ping`            | Nada, é só um teste                                                                       |

- Passe o corpo **como chegou**, antes de qualquer `JSON.parse`: a assinatura é do texto original.
- `headers` é um [`Headers`](https://developer.mozilla.org/docs/Web/API/Headers) padrão. No Express e no Fastify, monte um com os três cabeçalhos `webhook-id`, `webhook-timestamp` e `webhook-signature`.
- Responda `2xx` em até 10 segundos. Sem isso, o Aegis tenta de novo por cerca de dois dias.

## License / Licença

MIT
