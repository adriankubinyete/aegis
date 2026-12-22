// The permissions of Aegis in plain words, by area. The keys are the API's (authorization/aegis-catalog.ts in the IdP);
// aegis-perms.test.ts checks that both lists stay the same.

/** `sensitive`: hard to undo, or gives a lot */
type Perm = { key: string; label: string; sensitive?: boolean };
export const AREAS: { name: string; perms: Perm[] }[] = [
  {
    name: "Usuários",
    perms: [
      { key: "users:read", label: "Ver todos os usuários" },
      { key: "users:create", label: "Criar usuários" },
      { key: "users:update", label: "Trocar o nome" },
      { key: "users.password:reset", label: "Mandar link de senha nova" },
      { key: "users.factors:reset", label: "Redefinir o segundo fator" },
      { key: "users:suspend", label: "Suspender e reativar" },
      { key: "users.avatar:manage", label: "Trocar a foto" },
      { key: "users:delete", label: "Excluir contas", sensitive: true },
    ],
  },
  {
    name: "Aplicativos",
    perms: [
      { key: "catalog:read", label: "Ver aplicativos" },
      { key: "catalog:manage", label: "Criar e editar aplicativos" },
      { key: "orgs.entitlements:manage", label: "Liberar aplicativo para uma organização" },
    ],
  },
  {
    name: "Organizações",
    perms: [
      { key: "orgs:create", label: "Criar organizações" },
      { key: "orgs:update", label: "Editar organizações" },
      { key: "orgs:suspend", label: "Suspender e excluir organizações", sensitive: true },
    ],
  },
  {
    name: "Membros das organizações",
    perms: [
      { key: "members:read", label: "Ver membros" },
      { key: "members:invite", label: "Convidar" },
      { key: "members:manage", label: "Suspender e remover membros" },
      { key: "members.roles:manage", label: "Mudar o papel na organização" },
      { key: "access:assign", label: "Dar acesso a aplicativos e cuidar dos grupos" },
      { key: "access:assign_all", label: "Dar qualquer papel, até a donos" },
      { key: "access.grants:manage", label: "Dar exceções" },
    ],
  },
  {
    name: "Sistema",
    perms: [
      { key: "audit:read", label: "Ler a auditoria" },
      { key: "health:read", label: "Ver a saúde do sistema" },
      { key: "logs:read", label: "Ler os logs do IdP" },
      { key: "permissions:manage", label: "Mudar o acesso ao Aegis", sensitive: true },
    ],
  },
];
export const ALL_KEYS = AREAS.flatMap((a) => a.perms.map((p) => p.key));

/** what counts inside a company: all that a role there (Dono, Administrador, Membro) may hold */
export const COMPANY_KEYS = [
  "orgs:update",
  "members:read",
  "members:invite",
  "members:manage",
  "members.roles:manage",
  "access:assign",
  "access:assign_all",
  "access.grants:manage",
  "users:read",
  "audit:read",
];

/** starting points for a new group */
export const MODELS: { name: string; perms: string[] }[] = [
  {
    name: "Suporte",
    perms: ["users:read", "users.password:reset", "users.factors:reset", "users:suspend", "members:read", "members:invite", "audit:read"],
  },
  { name: "Aplicativos", perms: ["catalog:read", "catalog:manage", "orgs.entitlements:manage"] },
  { name: "Só leitura", perms: ["users:read", "catalog:read", "members:read", "audit:read", "health:read"] },
];

/** each permission a person has, with the groups that give it */
export function sumOf(groups: { name: string; permissions: string[] }[]): Map<string, string[]> {
  const out = new Map<string, string[]>();
  for (const g of groups) for (const k of g.permissions) out.set(k, [...(out.get(k) ?? []), g.name]);
  return out;
}

export const flip = (list: string[], x: string) => (list.includes(x) ? list.filter((y) => y !== x) : [...list, x]);
/** how many of the two lists differ */
export const changes = (a: string[], b: string[]) => a.filter((x) => !b.includes(x)).length + b.filter((x) => !a.includes(x)).length;
