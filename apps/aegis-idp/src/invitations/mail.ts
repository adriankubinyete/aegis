import type { Brand } from "../common/brand";
import { deliver, type Mailer, type MailLog } from "../common/mailer";
import type { InvitationsService, InviteLink } from "./contract";

/** Emails the invitation, or gives its link back to hand over (also when the send fails). */
export async function deliverInvite(
  d: { inv: InvitationsService; mailer: Mailer | null; log: MailLog; issuer: string },
  how: "email" | "link",
  to: string,
  orgName: string,
  l: InviteLink,
  /** the application that invites, when one does */
  app: Brand | null = null,
): Promise<{ emailed: boolean; token: string | null; link: string | null }> {
  const link = `${d.issuer}/invite${app ? `?app=${app.clientId}` : ""}#${l.token}`;
  const emailed =
    how === "email" &&
    (await deliver(d.mailer, d.log, {
      to,
      ...(app?.color ? { fromName: app.name } : {}),
      subject: `Convite para ${orgName}`,
      text: `Você recebeu um convite para entrar em ${orgName}.\n\nAbra este link para aceitar (vale 1 hora e funciona uma vez):\n${link}\n\nSe você não esperava este convite, ignore este e-mail.`,
    }));
  if (!emailed) return { emailed, token: l.token, link };
  await d.inv.markEmailed(l.id);
  return { emailed, token: null, link: null };
}
