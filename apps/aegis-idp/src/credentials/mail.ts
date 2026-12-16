import type { Brand } from "../common/brand";
import { deliver, type Mailer, type MailLog } from "../common/mailer";
import type { CredentialsService, PasswordLink } from "./contract";

const VALID = { activate: "7 dias", reset: "24 horas", self: "1 hora" };

/**
 * Emails the link, or gives it back to hand over. A send that fails also gives it back. Only a link that went out by
 * email, and was shown to nobody, counts as proof of the address.
 */
export async function deliverPasswordLink(
  d: { credentials: CredentialsService; mailer: Mailer | null; log: MailLog; issuer: string },
  to: string,
  l: PasswordLink,
  how: "email" | "link",
  self = false,
  /** the application this is for: the link leads back to it, and with a brand the mail speaks for it */
  app: Brand | null = null,
): Promise<{ emailed: boolean; link: string | null }> {
  const link = `${d.issuer}/password${app ? `?app=${app.clientId}` : ""}#${l.token}`;
  if (how === "link") return { emailed: false, link };
  const activate = l.kind === "activate";
  const name = app?.color ? app.name : "Aegis";
  const ask = activate
    ? `Uma conta foi criada para você: ${name}. Abra este link para escolher sua senha`
    : "Abra este link para escolher uma nova senha";
  const emailed = await deliver(d.mailer, d.log, {
    to,
    ...(app?.color ? { fromName: app.name } : {}),
    subject: activate ? `Ative sua conta: ${name}` : `Redefinir sua senha: ${name}`,
    text: `${ask} (vale ${VALID[self ? "self" : l.kind]} e funciona uma vez):\n${link}\n\nSe você não esperava este e-mail, ignore: nada muda na sua conta.`,
  });
  if (!emailed) return { emailed, link };
  await d.credentials.markEmailed(l.id);
  return { emailed, link: null };
}
