# @pvx/aegis

SDK do Aegis para o seu servidor: login (OIDC com PKCE), organizações e webhooks. Não use no navegador.

```sh
npm install @pvx/aegis
```

```ts
import { can, createAegis } from "@pvx/aegis";

const aegis = createAegis({
  issuer: "https://auth.example.com",
  clientId: process.env.AEGIS_CLIENT_ID!,
  clientSecret: process.env.AEGIS_CLIENT_SECRET,
  redirectUri: "https://app.example.com/callback",
});

// 1. guarde state, nonce, verifier e authAfter na sessão e redirecione para url
const { url, ...saved } = aegis.authorizeUrl();

// 2. na rota do redirectUri
const tokens = await aegis.handleCallback(new URL(req.url).searchParams, saved);
const claims = await aegis.verifyAccessToken(tokens.access_token);
can(claims, "meu-app:pedidos:ler");
```

- `createProvisioning`: gerencia as organizações e as pessoas do seu aplicativo.
- `verifyWebhook(secret, headers, rawBody)`: confere a assinatura e devolve o evento.
