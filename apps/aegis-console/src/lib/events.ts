// Audit actions for people: what happened, to which kind of thing, in Portuguese (the key stays visible for the curious).

/** an actor with an id and no email: the account was deleted since */
export const DELETED = "conta excluída";
/** Who did it: a person, an application (for someone, when it said so), or the system. */
export function actorText(e: {
  actorId: string | null;
  actorEmail: string | null;
  actorAppId: string | null;
  actorAppName: string | null;
}) {
  if (!e.actorAppId) return e.actorEmail ?? (e.actorId ? DELETED : "sistema");
  const app = e.actorAppName ?? "aplicativo excluído";
  return e.actorEmail ? `${app}, a pedido de ${e.actorEmail}` : app;
}

export const EVENT: Record<string, string> = {
  "auth.login": "Entrou",
  "auth.login_failed": "Falhou ao entrar",
  "auth.stepup": "Confirmou o segundo fator",
  "auth.logout": "Saiu",
  "auth.password_forgot": "Link de nova senha pedido na tela de login",
  "oidc.authorize": "Entrou em um aplicativo",
  "oidc.logout": "Saiu de um aplicativo",
  "invitation.accept": "Aceitou o convite",
  "invitation.create": "Convite criado",
  "invitation.link": "Novo link do convite",
  "invitation.cancel": "Convite cancelado",
  "org.create": "Organização criada",
  "org.update": "Organização alterada",
  "org.suspend": "Organização suspensa",
  "org.unsuspend": "Organização reativada",
  "org.icon_update": "Ícone da organização trocado",
  "org.delete": "Organização excluída",
  "org.entitlement.add": "Aplicativo liberado",
  "org.entitlement.remove": "Aplicativo tirado",
  "org.icon_remove": "Ícone da organização removido",
  "org.member.add": "Adicionado à organização",
  "org.member.remove": "Removido da organização",
  "org.member.suspend": "Suspenso na organização",
  "org.member.unsuspend": "Reativado na organização",
  "org.member.role_change": "Papel na organização mudou",
  "org.group.create": "Grupo de acesso criado",
  "org.group.update": "Grupo de acesso alterado",
  "org.group.delete": "Grupo de acesso excluído",
  "org.group.member_add": "Entrou em um grupo de acesso",
  "org.group.member_remove": "Saiu de um grupo de acesso",
  "aegis.access.set": "Acesso ao Aegis mudou",
  "aegis.group.create": "Grupo do Aegis criado",
  "aegis.group.update": "Grupo do Aegis alterado",
  "aegis.group.delete": "Grupo do Aegis excluído",
  "aegis.company_role.set": "Papel das organizações alterado",
  "app_access.set": "Papéis em um app mudaram",
  "app_access.grants.set": "Exceções mudaram",
  "org.app.managed": "Aplicativo passou a gerenciar a organização",
  "org.app.unmanaged": "Aplicativo deixou de gerenciar a organização",
  "org.app.everyone": "Aplicativo aberto a todos os membros",
  "org.app.chosen": "Aplicativo restrito a quem for escolhido",
  "org.app.suspend": "Organização fechada pelo aplicativo",
  "org.app.unsuspend": "Organização reaberta pelo aplicativo",
  "app_access.suspend": "Acesso suspenso pelo aplicativo",
  "app_access.unsuspend": "Acesso reativado pelo aplicativo",
  "app_access.remove": "Acesso a um app removido",
  "application.create": "Aplicativo criado",
  "application.update": "Aplicativo alterado",
  "application.delete": "Aplicativo excluído",
  "application.suspend": "Aplicativo suspenso",
  "application.unsuspend": "Aplicativo reativado",
  "application.rotate_secret": "Novo client secret",
  "application.icon_update": "Ícone do aplicativo trocado",
  "application.icon_remove": "Ícone do aplicativo removido",
  "application.webhook_set": "Webhook configurado",
  "application.webhook_secret": "Novo segredo do webhook",
  "application.webhook_remove": "Webhook removido",
  "role.create": "Papel criado",
  "role.update": "Papel alterado",
  "role.delete": "Papel excluído",
  "role.delete_many": "Papéis excluídos",
  "role.permissions.set": "Matriz alterada",
  "permission.create": "Permissão criada",
  "permission.delete": "Permissão excluída",
  "permission.delete_many": "Permissões excluídas",
  "user.create": "Conta criada",
  "user.update": "Nome alterado",
  "user.email_verified": "E-mail marcado como verificado",
  "user.activate": "Ativou a conta",
  "user.password_link": "Link de senha gerado",
  "user.password_reset": "Trocou a senha por um link",
  "user.suspend": "Conta suspensa",
  "user.unsuspend": "Conta reativada",
  "user.delete": "Conta excluída",
  "user.factors_reset": "Segundo fator redefinido",
  "user.avatar_update": "Foto trocada",
  "user.avatar_remove": "Foto removida",
  "user.google_link": "Conectou o Google",
  "user.google_unlink": "Desconectou o Google",
  "passkey.register": "Cadastrou uma chave de acesso",
  "passkey.delete": "Removeu uma chave de acesso",
  "totp.enroll": "Ativou o app autenticador",
  "totp.delete": "Desativou o app autenticador",
  "recovery.generate": "Gerou códigos de recuperação",
  "recovery.used": "Usou um código de recuperação",
  "signing_key.rotate": "Chave de assinatura trocada",
};

/** The kind of thing an action is about, by its key's prefix (the longest prefix wins: org.member before org). */
export const RESOURCES: [prefix: string, label: string][] = [
  ["org.member.", "Membro"],
  ["org.group.", "Grupo de acesso"],
  ["aegis.", "Acesso ao Aegis"],
  ["app_access.", "Acesso a aplicativo"],
  ["org.", "Organização"],
  ["application.", "Aplicativo"],
  ["role.", "Papel"],
  ["permission.", "Permissão"],
  ["user.", "Usuário"],
  ["invitation.", "Convite"],
  ["auth.", "Autenticação"],
  ["oidc.", "Entrada em aplicativo"],
  ["passkey.", "Chave de acesso"],
  ["totp.", "App autenticador"],
  ["recovery.", "Códigos de recuperação"],
  ["signing_key.", "Chave de assinatura"],
];
export const resourceOf = (action: string) => RESOURCES.find(([p]) => action.startsWith(p)) ?? null;

export type Tone = "success" | "info" | "error" | "warning" | "neutral";
const VERBS: [RegExp, string, Tone][] = [
  [/cancel$/, "Cancelado", "warning"],
  [/(webhook_set|webhook_secret)$/, "Atualizado", "info"],
  [/unmanaged$/, "Desligado", "warning"],
  [/managed$/, "Ligado", "success"],
  [/activate$/, "Ativado", "success"],
  [/(invitation\.link|password_link|password_forgot)$/, "Link gerado", "info"],
  [/password_reset$/, "Atualizado", "info"],
  [/(login_failed|reuse)$/, "Falhou", "error"],
  [/(delete|delete_many|remove|icon_remove|avatar_remove|webhook_remove)$/, "Excluído", "error"],
  [/unsuspend$/, "Reativado", "success"],
  [/suspend$/, "Suspenso", "warning"],
  [/factors_reset$/, "Redefinido", "warning"],
  [/(create|add|register|enroll|generate)$/, "Criado", "success"],
  [/accept$/, "Aceito", "success"],
  [/(update|set|role_change|rotate|rotate_secret|icon_update|avatar_update)$/, "Atualizado", "info"],
  [/(login|stepup|authorize)$/, "Entrou", "neutral"],
  [/logout$/, "Saiu", "neutral"],
  [/used$/, "Usado", "neutral"],
];
/** The verb of an action as a badge: "Criado", "Atualizado", "Excluído"... */
export function verbOf(action: string): { label: string; tone: Tone } {
  const v = VERBS.find(([re]) => re.test(action));
  return v ? { label: v[1], tone: v[2] } : { label: action.split(".").pop() ?? action, tone: "neutral" };
}

/** The known actions of one resource, for the "Ação" filter. */
export const actionsOf = (prefix: string) => Object.keys(EVENT).filter((a) => a.startsWith(prefix) && resourceOf(a)?.[0] === prefix);
