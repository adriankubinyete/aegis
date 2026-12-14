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
