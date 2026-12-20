# Aegis Console

O console de administração do Aegis: React, Vite, Tailwind e componentes shadcn/ui. Em produção, o IdP serve o build em `/console/`, ou na raiz de um endereço próprio (`CONSOLE_URL`).

```bash
bun run dev:console   # da raiz do repositório: http://localhost:5173/console/ (precisa do IdP na porta 3000)
bun run build         # gera apps/aegis-console/dist
```

| Caminho              | O que é                                                                                 |
| -------------------- | --------------------------------------------------------------------------------------- |
| `src/pages/`         | Uma tela por arquivo                                                                    |
| `src/components/ui/` | Componentes base (shadcn). Todos aparecem na tela Componentes, só para a equipe         |
| `src/api.ts`         | Cliente da API, com os tipos de `packages/contracts`. Cuida do CSRF e da volta ao login |
| `src/theme.ts`       | Cores e estilos. O visual segue o [DESIGN.md](../../DESIGN.md)                          |

O console só esconde o que a pessoa não pode fazer. Quem decide é sempre a API.
