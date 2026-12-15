import nodemailer from "nodemailer";

/** Outgoing mail. Plain text only: the mail goes to any address and carries admin-written text (org names). */
export interface Mailer {
  send(m: { to: string; subject: string; text: string }): Promise<void>;
}

/** SMTP_URL, e.g. smtp://user%40gmail.com:app-password@smtp.gmail.com:587 (STARTTLS) or smtps://...:465. */
export function smtpMailer(url: string, from: string): Mailer {
  const t = nodemailer.createTransport(url, { from });
  return {
    async send(m) {
      await t.sendMail({ ...m, from });
    },
  };
}

export type MailLog = { warn(o: object, msg: string): void };
/** Never throws: false when there is no mailer or the send failed. What was in the mail is never logged. */
export async function deliver(mailer: Mailer | null, log: MailLog, m: { to: string; subject: string; text: string }) {
  if (!mailer) return false;
  try {
    await mailer.send(m);
    return true;
  } catch (e) {
    log.warn({ ns: "mail", err: (e as Error).message }, "email failed");
    return false;
  }
}

/** Tests: keeps what was sent; `fail` makes every send throw. */
export function fakeMailer(o: { fail?: boolean } = {}) {
  const sent: { to: string; subject: string; text: string }[] = [];
  const mailer: Mailer = {
    async send(m) {
      if (o.fail) throw new Error("smtp down");
      sent.push(m);
    },
  };
  return { mailer, sent };
}
