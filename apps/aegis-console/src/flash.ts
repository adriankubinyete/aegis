// The IdP pages leave a one-time note in sessionStorage after a sign-in (static/toast.js, same origin); the console
// greets with a success toast. sessionStorage is untrusted: only known values pass, the rest is ignored.

export const FLASH_KEY = "aegis.flash";

const BY_METHOD: Record<string, string> = {
  password: "Com senha.",
  passkey: "Com chave de acesso.",
  totp: "Com app autenticador.",
  recovery: "Com código de recuperação. Troque o fator perdido em Segurança.",
};

export function signedInMessage(raw: string | null): { title: string; description?: string } | null {
  try {
    const v = JSON.parse(raw ?? "null") as { kind?: unknown; method?: unknown } | null;
    if (v?.kind !== "signed-in") return null;
    const description = typeof v.method === "string" ? BY_METHOD[v.method] : undefined;
    return description ? { title: "Login feito.", description } : { title: "Login feito." };
  } catch {
    return null;
  }
}

/** Reads and removes the note (shown once). */
export function takeSignedIn() {
  try {
    const raw = sessionStorage.getItem(FLASH_KEY);
    sessionStorage.removeItem(FLASH_KEY);
    return signedInMessage(raw);
  } catch {
    return null;
  }
}
