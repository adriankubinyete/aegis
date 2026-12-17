# Aegis: arquivos da marca

Escudo Δ, paleta Azul-noite + Ciano. Abra `previa.html` no navegador para ver tudo.

## Cores

| Nome       | Hex       | Uso                                           |
| ---------- | --------- | --------------------------------------------- |
| Azul-noite | `#1E3A8A` | cor da marca                                  |
| Ciano      | `#22D3EE` | destaque, só sobre fundo escuro ou azul-noite |
| Tinta      | `#090F22` | fundo escuro, texto no claro                  |
| Papel      | `#EEF3FB` | fundo claro, texto no escuro                  |

## Qual arquivo usar

| Arquivo                                       | Quando                                                   |
| --------------------------------------------- | -------------------------------------------------------- |
| `svg/logo-horizontal-claro.svg`               | cabeçalho do site em fundo claro (padrão)                |
| `svg/logo-horizontal-escuro.svg`              | cabeçalho em fundo escuro                                |
| `svg/logo-horizontal-branco.svg`              | sobre foto ou sobre a cor da marca                       |
| `svg/logo-vertical-*.svg`                     | espaço quadrado: tela de login, rodapé, capa             |
| `svg/logotipo-*.svg`                          | só o nome, quando o símbolo já aparece perto             |
| `svg/simbolo.svg`                             | só o escudo, fundo claro                                 |
| `svg/simbolo-escuro.svg`                      | só o escudo, fundo escuro (Δ em ciano)                   |
| `svg/simbolo-branco.svg`, `simbolo-preto.svg` | uma cor só (impressão, carimbo, marca d'água)            |
| `svg/icone-app.svg`                           | ícone com fundo e cantos arredondados                    |
| `png/og-image.png`                            | imagem de compartilhamento (1200 × 630)                  |
| `favicon/`                                    | favicon e ícones do navegador; copie para a raiz do site |

Prefira SVG. Os PNGs têm fundo transparente (menos o ícone de app e a og-image). O nome está convertido em curvas: não precisa da fonte instalada.

## No `<head>` do site

```html
<link rel="icon" href="/favicon.ico" sizes="48x48">
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
<link rel="apple-touch-icon" href="/apple-touch-icon.png">
<link rel="manifest" href="/site.webmanifest">
<meta name="theme-color" content="#1E3A8A">
<meta property="og:image" content="https://SEU-DOMINIO/og-image.png">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
```

Logo no cabeçalho, com troca automática para o modo escuro:

```html
<picture>
  <source srcset="/marca/logo-horizontal-escuro.svg" media="(prefers-color-scheme: dark)">
  <img src="/marca/logo-horizontal-claro.svg" alt="Aegis" height="32">
</picture>
```

## Regras rápidas

- Área de proteção: deixe em volta do logo um espaço livre de pelo menos metade da altura do escudo.
- Tamanho mínimo: escudo com 16 px (favicon), logo horizontal com 24 px de altura.
- Não use ciano sobre fundo claro (contraste 1,8:1); no claro o destaque é o azul-noite.
- Não estique, não gire, não troque a fonte do nome, não coloque sombra ou degradê.

## Fonte

Space Grotesk (SIL Open Font License), Inter e JetBrains Mono, todas no Google Fonts.
`gerar.mjs` refaz todos os arquivos: `node gerar.mjs SpaceGrotesk-Bold.ttf saida/` (precisa de `opentype.js`, `@resvg/resvg-js` e `png-to-ico`).
