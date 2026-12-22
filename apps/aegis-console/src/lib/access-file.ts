// Papéis e permissões de um aplicativo num arquivo JSON, para levar de um aplicativo (ou ambiente) para outro.
// As permissões vão sem o slug ("panel:view"), então o mesmo arquivo serve em qualquer aplicativo.

export const ACCESS_FORMAT = "aegis.app-access";
/** os limites da API: 500 permissões por papel, 100 papéis por gravação */
const MAX_PERMS = 500;
const MAX_ROLES = 100;
/** um arquivo maior que isso não é deste formato */
export const ACCESS_FILE_MAX_BYTES = 512 * 1024;

const SEGMENT = /^[a-z][a-z0-9_-]*$/;
const RESOURCE = /^[a-z][a-z0-9_-]*(\.[a-z][a-z0-9_-]*)*$/;

export type AccessFile = {
  permissions: { resource: string; action: string }[];
  roles: { name: string; delegable: boolean; permissions: string[] }[];
};
type Perm = { id: string; resource: string; action: string };
type Role = { id: string; name: string; delegable: boolean; permissionIds: string[] };

const keyOf = (p: { resource: string; action: string }) => `${p.resource}:${p.action}`;

/** O arquivo de um aplicativo: as permissões e os papéis, em ordem, para o diff ficar estável. */
export function exportAccess(perms: Perm[], roles: Role[]) {
  const byId = new Map(perms.map((p) => [p.id, keyOf(p)]));
  return {
    format: ACCESS_FORMAT,
    version: 1,
    permissions: perms.map(keyOf).sort(),
    roles: [...roles]
      .sort((a, b) => a.name.localeCompare(b.name))
      .map((r) => ({
        name: r.name,
        delegable: r.delegable,
        permissions: r.permissionIds.flatMap((id) => byId.get(id) ?? []).sort(),
      })),
  };
}

const fail = (why: string): never => {
  throw new Error(`Arquivo inválido: ${why}`);
};

/** Um papel do arquivo: nome válido e único, e só permissões que o arquivo declara. */
function parseRole(x: unknown, known: Set<string>, names: Set<string>) {
  const r = x as { name?: unknown; delegable?: unknown; permissions?: unknown };
  if (typeof r?.name !== "string" || r.name.length > 64 || !SEGMENT.test(r.name))
    fail(`o papel ${JSON.stringify(r?.name).slice(0, 80)} tem um nome inválido.`);
  const name = r.name as string;
  if (names.has(name)) fail(`o papel ${name} aparece duas vezes.`);
  names.add(name);
  if (r.delegable !== undefined && typeof r.delegable !== "boolean") fail(`"delegable" do papel ${name} tem que ser true ou false.`);
  if (!Array.isArray(r.permissions) || r.permissions.length > MAX_PERMS) fail(`as permissões do papel ${name} têm que ser uma lista.`);
  const own = r.permissions as unknown[];
  for (const k of own)
    if (typeof k !== "string" || !known.has(k))
      fail(`o papel ${name} usa ${JSON.stringify(k).slice(0, 80)}, que não está em "permissions".`);
  return { name, delegable: r.delegable === true, permissions: [...new Set(own as string[])] };
}

/** Lê e confere o arquivo (formato, tamanhos, nomes). Lança com o motivo em português. */
export function parseAccess(text: string): AccessFile {
  if (text.length > ACCESS_FILE_MAX_BYTES) fail("grande demais.");
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    fail("não é JSON.");
  }
  const f = raw as { format?: unknown; version?: unknown; permissions?: unknown; roles?: unknown };
  if (f?.format !== ACCESS_FORMAT || f.version !== 1) fail(`o formato não é ${ACCESS_FORMAT} versão 1.`);
  if (!Array.isArray(f.permissions) || f.permissions.length > MAX_PERMS) fail(`"permissions" tem que ser uma lista de até ${MAX_PERMS}.`);
  if (!Array.isArray(f.roles) || f.roles.length > MAX_ROLES) fail(`"roles" tem que ser uma lista de até ${MAX_ROLES}.`);
  const permissions = (f.permissions as unknown[]).map((k) => {
    const [resource = "", action = "", extra] = typeof k === "string" ? k.split(":") : [];
    if (extra !== undefined || resource.length > 128 || action.length > 64 || !RESOURCE.test(resource) || !SEGMENT.test(action))
      fail(`a permissão ${JSON.stringify(k).slice(0, 80)} não é recurso:ação.`);
    return { resource, action };
  });
  const known = new Set(permissions.map(keyOf));
  if (known.size !== permissions.length) fail("há permissões repetidas.");
  const names = new Set<string>();
  const roles = (f.roles as unknown[]).map((x) => parseRole(x, known, names));
  return { permissions, roles };
}

/**
 * O que importar faz neste aplicativo: soma, nunca apaga. Cria as permissões e os papéis que faltam e deixa cada papel
 * do arquivo com exatamente as permissões do arquivo; papéis e permissões que só existem aqui ficam como estão.
 */
export function planImport(file: AccessFile, perms: Perm[], roles: Role[]) {
  const have = new Set(perms.map(keyOf));
  const byName = new Map(roles.map((r) => [r.name, r]));
  const idOf = new Map(perms.map((p) => [keyOf(p), p.id]));
  const newPerms = file.permissions.filter((p) => !have.has(keyOf(p)));
  const newRoles = file.roles.filter((r) => !byName.has(r.name));
  const changedRoles = file.roles.filter((r) => {
    const cur = byName.get(r.name);
    if (!cur) return false;
    const now = new Set(cur.permissionIds);
    const want = r.permissions.map((k) => idOf.get(k));
    return want.length !== now.size || want.some((id) => !id || !now.has(id));
  });
  return { newPerms, newRoles, changedRoles, nothing: !newPerms.length && !newRoles.length && !changedRoles.length };
}
