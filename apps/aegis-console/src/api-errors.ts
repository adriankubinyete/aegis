// The API answers in English (code + message); the console speaks pt-BR. Exact message first (it carries the detail),
// then the error code, then the HTTP status. api-errors.test.ts checks every message here still exists in the IdP.

export const BY_MESSAGE: Record<string, string> = {
  // conflict (409)
  "Application slug already exists": "Já existe um aplicativo com esse slug.",
  "Public clients have no secret": "Clientes públicos não têm client secret.",
  "Role name already exists in this application": "Já existe um papel com esse nome neste aplicativo.",
  "Permission already exists": "Essa permissão já existe.",
  "Organization slug already exists": "Já existe uma organização com esse slug.",
  "Already a member": "Essa pessoa já é membro.",
  "This account must keep a second factor; add another before removing this one":
    "Esta conta precisa manter um segundo fator. Adicione outro antes de remover este.",
  "This account must keep a second factor; add a passkey before removing the authenticator app":
    "Esta conta precisa manter um segundo fator. Adicione uma chave de acesso antes de remover o app autenticador.",
  "This passkey is already registered": "Essa chave de acesso já está cadastrada.",
  "Set up a passkey or an authenticator app first": "Configure uma chave de acesso ou um app autenticador antes.",
  "An authenticator app is already set up; remove it first": "Já existe um app autenticador. Remova-o antes.",
  "A Google account is already connected; disconnect it first": "Já existe uma conta do Google conectada. Desconecte-a antes.",
  "Google is the only way into this account; create a password first":
    'O Google é a única forma de entrar nesta conta. Crie uma senha antes, em "Esqueci minha senha" na tela de login.',
  "Email already registered": "Esse e-mail já está cadastrado.",
  "Organization is suspended": "A organização está suspensa.",
  "You cannot reset your own factors": "Você não pode redefinir o seu próprio segundo fator.",
  "You cannot delete yourself": "Você não pode excluir a si mesmo.",
  "This person is the only owner of an organization; give it another owner or delete it first":
    "Essa pessoa é a única dona de uma organização. Promova outro dono ou exclua a organização antes.",
  "You cannot suspend yourself": "Você não pode suspender a si mesmo.",
  "The bootstrap account cannot be deleted": "A conta de emergência do Aegis (SEED_OWNER_LOGIN) não pode ser excluída.",
  "The bootstrap account cannot be suspended": "A conta de emergência do Aegis (SEED_OWNER_LOGIN) não pode ser suspensa.",
  "You cannot make a password link for yourself": 'Para trocar a sua própria senha, use "Esqueci minha senha" na tela de login.',
  "The account is suspended": "A conta está suspensa. Reative antes de gerar um link.",
  "A service account has no password": "Contas de serviço não têm senha.",
  "The invitation was already accepted": "Este convite já foi aceito.",
  "The invitation was canceled": "Este convite foi cancelado.",
  "The invitation is no longer pending": "Este convite não está mais pendente. Recarregue a lista.",
  "Only an application with a client secret can manage organizations":
    "Só um aplicativo confidencial (com client secret) pode gerenciar empresas.",
  "This application cannot manage organizations": "Este aplicativo não está liberado para gerenciar empresas.",
  "Every member of the organization enters this application":
    "Todos os membros da organização entram neste aplicativo. Mude para só quem for escolhido antes.",
  "Only an integrated application can be open to every member": "Só um aplicativo integrado pode ser aberto a todos os membros.",
  "This application manages who enters here": "Este aplicativo gerencia os membros desta organização, então ele decide quem entra.",
  "An access group with this name already exists": "Já existe um grupo de acesso com esse nome.",
  "The first account always has full access": "A primeira conta não perde o acesso total.",
  "Aegis needs at least one person with full access": "O Aegis precisa de pelo menos uma pessoa com acesso total.",
  "A service account has no access to Aegis": "Contas de serviço não mexem no Aegis.",
  "This slug is reserved": "Esse slug é reservado.",
  // 422 / 400
  "Unknown access group": "Grupo de acesso desconhecido. Recarregue a página.",
  "Unknown member": "Membro desconhecido. Recarregue a página.",
  "Permission belongs to another application": "Essa permissão pertence a outro aplicativo.",
  "Unknown role or role of another application": "Papel desconhecido ou de outro aplicativo.",
  "Unknown role": "Papel desconhecido.",
  "Invalid cursor": "Página inválida. Recarregue a lista.",
  "name and password are required for a new account": "Nome e senha são obrigatórios para uma conta nova.",
  "Webhook address must use https": "O endereço do webhook precisa ser https.",
  "Webhook address not found by name": "O endereço do webhook não foi encontrado.",
  "Webhook address not allowed": "O webhook não pode apontar para um endereço interno do servidor.",
  // not found (404): `${resource} not found`
  "Application not found": "Aplicativo não encontrado.",
  "Role not found": "Papel não encontrado.",
  "Permission not found": "Permissão não encontrada.",
  "Invitation not found": "Convite não encontrado.",
  "Organization not found": "Organização não encontrada.",
  "Member not found": "Membro não encontrado.",
  "Passkey not found": "Chave de acesso não encontrada.",
  "Authenticator app not found": "App autenticador não encontrado.",
  "User not found": "Usuário não encontrado.",
  "Access group not found": "Grupo de acesso não encontrado.",
};

const BY_CODE: Record<string, string> = {
  unauthorized: "Sua sessão expirou. Entre de novo.",
  mfa_required: "Confirme com um segundo fator (chave de acesso ou app autenticador) antes.",
  forbidden: "Você não tem permissão para isso.",
  ip_not_allowed: "Quem mexe no Aegis não pode usar o console a partir desta rede.",
  not_found: "Não encontrado.",
  conflict: "Não foi possível concluir: há um conflito com o estado atual.",
  validation_error: "Confira os campos destacados.",
  bad_request: "Confira os dados informados.",
  unprocessable_entity: "Confira os dados informados.",
  passkey_failed: "Não foi possível confirmar a chave de acesso.",
  recovery_failed: "Código de recuperação inválido ou já usado.",
  totp_failed: "Código inválido.",
  totp_locked: "Muitos códigos errados. Tente de novo em 15 minutos.",
  invitation_invalid: "Este convite é inválido, expirou ou já foi usado.",
};

const BY_STATUS: Record<number, string> = {
  429: "Muitas tentativas. Aguarde um minuto e tente de novo.",
};

const NETWORK = /failed to fetch|load failed|networkerror/i;

/**
 * Portuguese text for an API error. `client_error` (raised in the browser) keeps its own text, except network failures;
 * `invalid_input` (the console's own check, request-check.ts) is already in Portuguese.
 */
export function apiErrorText(e: { code: string; message: string; status: number }): string {
  if (e.code === "invalid_input") return e.message;
  if (e.code === "client_error")
    return NETWORK.test(e.message) ? "Sem conexão com o servidor. Confira sua rede e tente de novo." : e.message;
  return (
    BY_MESSAGE[e.message] ??
    BY_CODE[e.code] ??
    BY_STATUS[e.status] ??
    (e.status >= 500 ? `Erro no servidor (${e.status}). Tente de novo em instantes.` : `Não foi possível concluir (erro ${e.status}).`)
  );
}

/** WebAuthn errors come from the browser in English. */
const WEBAUTHN: Record<string, string> = {
  NotAllowedError: "A chave de acesso foi cancelada, o tempo acabou ou outro pedido já estava aberto.",
  InvalidStateError: "Essa chave de acesso já está cadastrada neste dispositivo.",
  SecurityError: "Este endereço não pode usar chaves de acesso.",
  AbortError: "A chave de acesso foi cancelada.",
};

/** Portuguese text for an error the browser raised, or null when it is not one we know. */
export function browserErrorText(e: unknown): string | null {
  return e instanceof DOMException ? (WEBAUTHN[e.name] ?? "Não foi possível usar a chave de acesso.") : null;
}

/**
 * The server did not answer with an API error: a 5xx (or no status) with no JSON body, so no API code, or a
 * network failure in the browser. The console shows "O servidor não respondeu." for these.
 */
export function noResponse(e: { code: string; message: string; status: number }): boolean {
  if (e.code === "client_error") return NETWORK.test(e.message);
  return e.code === "unknown" && (e.status >= 500 || e.status === 0);
}
