// JSON POST with the CSRF header. On failure throws an Error (with the `code`) whose message is the Portuguese text for the
// API error code: the API answers in English (code + message), the pages speak pt-BR.
const MESSAGES = {
  passkey_failed: "Não foi possível confirmar a chave de acesso.",
  recovery_failed: "Código de recuperação inválido ou já usado.",
  totp_failed: "Código incorreto. Tente novamente.",
  totp_locked: "Muitos códigos errados. Tente de novo em 15 minutos.",
  mfa_required: "Confirme com um segundo fator (chave de acesso ou app autenticador) antes.",
  link_invalid: "Este link é inválido, expirou ou já foi usado.",
  mail_unavailable: "O envio de e-mails não está configurado. Fale com um administrador.",
  invitation_invalid: "Este convite é inválido, expirou ou já foi usado.",
  unauthorized: "Sua sessão expirou. Entre de novo.",
  forbidden: "Você não tem permissão para isso.",
  not_found: "Não encontrado.",
  validation_error: "Confira os dados informados.",
  bad_request: "Confira os dados informados.",
};
const BY_STATUS = {
  409: "Não foi possível concluir: o estado mudou. Recarregue a página.",
  429: "Muitas tentativas. Aguarde um minuto e tente de novo.",
};

/** Portuguese text for an API error; the English API message is kept on `cause` for debugging. */
export function errorText(status, error) {
  return MESSAGES[error?.code] ?? BY_STATUS[status] ?? `Não foi possível concluir (erro ${status}). Tente de novo.`;
}

export async function post(url, csrf, body) {
  const r = await fetch(url, {
    method: "POST",
    credentials: "same-origin",
    headers: { "x-csrf-token": csrf, ...(body ? { "content-type": "application/json" } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  }).catch((cause) => {
    throw new Error("Sem conexão com o servidor. Tente de novo.", { cause });
  });
  const data = await r.json().catch(() => null);
  if (!r.ok) throw Object.assign(new Error(errorText(r.status, data?.error), { cause: data?.error?.message }), { code: data?.error?.code });
  return data;
}
