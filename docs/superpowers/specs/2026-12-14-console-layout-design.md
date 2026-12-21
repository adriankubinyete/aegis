# Console: layout novo sobre shadcn

Status: aprovado em 2026-12-14. Mock de referência (descartável): `.superpowers/brainstorm/870-1797280740/content/console-layout-v26.html`.

## Por quê

O console tem um layout simples (menu no topo) e componentes feitos à mão. A ideia é ter o layout do Ramal PABX (barra lateral, busca Ctrl K, barra de título com seletor de organização e breadcrumb) e um conjunto completo de primitivos, nos dois estilos (`modern` e `cgit`), sem reimplementar o que o Radix já resolve.

## Decisões

- **Base: shadcn (Radix) com a CLI.** `components.json` apontando para `src/components/ui`, `@/lib/utils`, Tailwind 4. Componentes novos: sidebar, breadcrumb, dropdown-menu, select, tooltip, command (Ctrl K), sonner (toasts), tabs, radio-group, alert, alert-dialog, skeleton, popover. Ícones: lucide-react.
- **Os tokens de cor atuais continuam a fonte da verdade** (`src/styles.css` + `src/theme.ts`). As variáveis que o shadcn espera (popover, accent, sidebar...) são mapeadas para esses tokens. Nada de cor solta em componente.
- **Layout**:
  - barra lateral: logo, busca (abre a paleta Ctrl K), menu agrupado (Gestão: Organizações, Aplicativos, Usuários; Registros: Auditoria, Saúde; Conta: Segurança, Aparência), rodapé com usuário e Sair; recolhe para só ícones;
  - barra de título (44px, fundo opaco, fixa no topo): botão de recolher, separador de altura cheia, seletor de organização (dropdown), breadcrumb;
  - paleta Ctrl K: páginas e ações, filtra ao digitar, setas + Enter.
- **Página "Componentes"** (`/console/componentes`), visível só para a equipe da plataforma: todos os primitivos com os componentes reais. Substitui o mock HTML.
- **Visual aprovado no mock** (vale para os dois estilos, salvo indicação):
  - erro: banner com ícone, título, frase de ação, ✕ na cor do banner, "Detalhes técnicos" recolhido (seta própria, sem fundo no hover) com código, status e requisição + botão copiar (ícone em quadrado de 28px); variante amarela "O servidor não respondeu" para resposta sem corpo JSON, com "Tentar de novo" na cor do banner;
  - botão perigo: sólido, vermelho fechado (`#a3302a` escuro, `#c0392b` claro);
  - select: lista própria (sem a nativa), sem ✓ no item escolhido, texto nunca quebra linha, a lista cresce para caber;
  - textarea: só redimensiona para baixo, com altura mínima e máxima;
  - tooltips: neutro, informativo, sucesso, aviso, erro, com seta;
  - toasts: informativo, sucesso, aviso, erro; erro e aviso com fundo e contorno da cor; ação em cor de texto sublinhada; somem em 4 s (erro fica), pausam no hover; aparecem acima de modais;
  - modais: ícone + título na primeira linha, descrição abaixo na largura toda, corpo na largura toda; fecham clicando fora (só se o clique começa e termina fora) e com Esc; travam a rolagem da página; dropdowns abrem por cima do modal; exclusão pede para digitar o nome;
  - imagem: slot com prévia, PNG/JPG/WebP até 1 MB (sem SVG); upload: arrastar ou escolher, CSV/JSON até 5 MB, máximo 5 arquivos, erro por arquivo.
- **Só no `cgit`**: tudo monoespaçado, cantos retos, sem animação nem transição, tabelas zebradas; hover = fundo na cor secundária forte (c30) com texto escuro e sublinhado (botões, itens de menu e de select, breadcrumb, itens da barra lateral); primário e perigo só sublinham; ícones dentro de um item em hover herdam a cor do texto (o ✓ sumia); foco do teclado com contorno na cor c30; badges viram `[texto]` na cor do tipo; o botão de ajuda vira `[?]`; checkbox com borda de 2px na cor de destaque e, marcado, um quadrado preenchido dentro.

## Fora do escopo

- Mudar a API, as rotas ou o comportamento das telas existentes: só layout e componentes.
- Traduções: as telas já estão em português.

## Para quem for construir

- Os limites de entrada do CLAUDE.md valem para os primitivos novos (maxLength, tipos e tamanhos de arquivo, quantidade).
- `limits.test.ts` continua passando; testes novos para a regra de visibilidade da página Componentes e para a paleta (filtro).
