// What changes for a person when their access changes. The Aegis is the only door of a controlled application; an
// integrated one may have its own (a password there), so the text never promises that the person is out of it.
const list = (xs: string[]) => new Intl.ListFormat("pt-BR").format(xs);
const byGroups = (names: string[]) => `${names.length > 1 ? "pelos grupos" : "pelo grupo"} ${list(names)}`;
const OWN_PASSWORD = "ainda pode entrar se tiver senha no próprio aplicativo";

type Change = { who: string; app: string; integrated: boolean };

/** Asked before the person's own access to an app is taken away. `groups`: the ones that still open it. */
export function removeAccessQuestion({ who, app, integrated, groups }: Change & { groups: string[] }) {
  const effect = groups.length
    ? `${who} continua entrando ${byGroups(groups)}${integrated ? "" : ", e perde os papéis e as exceções individuais"}.`
    : integrated
      ? `${who} não entra mais em ${app} pelo Aegis, mas ${OWN_PASSWORD}.`
      : `${who} não entra mais em ${app} e perde os papéis e as exceções que tem nele.`;
  return `Tirar o acesso de ${who} a ${app} nesta organização? ${effect}`;
}

/** Said after the access is given. A suspended person enters only when reactivated. */
export function accessGiven({ who, app, integrated, suspended }: Change & { suspended: boolean }) {
  if (suspended) return `${who} vai poder entrar em ${app} quando a suspensão na organização acabar.`;
  return integrated ? `${who} já pode entrar em ${app} pelo Aegis.` : `${who} já pode entrar em ${app}, ainda sem papel.`;
}

/** The end of the question about leaving (or being suspended from) the organization: its integrated apps by name. */
export function integratedLeft(apps: string[]) {
  if (!apps.length) return "";
  const some = apps.length > 3 ? [...apps.slice(0, 2), `mais ${apps.length - 2}`] : apps;
  return `, mas em ${list(some)} ${OWN_PASSWORD}`;
}

export const takeAppQuestion = (app: string, integrated: boolean) =>
  `Tirar ${app} desta organização? ${
    integrated
      ? "Os membros não entram mais nele pelo Aegis, mas quem tiver senha no próprio aplicativo ainda pode entrar."
      : "Os membros perdem o acesso a ele e os papéis que tinham nele."
  }`;

export const groupChanged = (who: string, group: string, on: boolean) =>
  on
    ? `${who} entrou no grupo ${group} e ganhou o acesso que o grupo libera.`
    : `${who} saiu do grupo ${group} e perdeu o acesso que vinha só do grupo.`;

/** Under the form that puts an existing account in an organization. */
export const JOIN_HINT = "A pessoa já entra nos aplicativos abertos a todos os membros, e os outros você libera depois.";
