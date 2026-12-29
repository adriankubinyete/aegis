import nodemailer from "nodemailer";

/** Outgoing mail. Plain text only: the mail goes to any address and carries admin-written text (org names). */
export type Mail = {
  to: string;
  subject: string;
  text: string /** shown as the sender; the address stays MAIL_FROM's */;
  fromName?: string;
};
export interface Mailer {
  send(m: Mail): Promise<void>;
  /** connects and signs in without sending anything; throws when that fails */
  verify(): Promise<void>;
  /** false: no SMTP is set now (a mailer that reads its settings at each send) */
  enabled?(): Promise<boolean>;
}

/** whether email goes out now */
export const mailOn = async (m: Mailer | null) => (m ? ((await m.enabled?.()) ?? true) : false);

export type SmtpOptions = { host: string; port: number; user?: string; password?: string; from: string; requireTls?: boolean };

/** Port 465 uses TLS from the start; any other port upgrades with STARTTLS: when the server offers it,
 *  or always with `requireTls` (production), so nobody in the middle can hide the offer and read the password. */
export function smtpMailer({ host, port, user, password, from, requireTls }: SmtpOptions): Mailer {
  const t = nodemailer.createTransport(
    { host, port, secure: port === 465, requireTLS: requireTls && port !== 465, auth: user ? { user, pass: password } : undefined },
    { from },
  );
  const address = /<([^>]+)>/.exec(from)?.[1] ?? from;
  return {
    async send({ fromName, ...m }) {
      await t.sendMail({ ...m, from: fromName ? { name: fromName, address } : from });
    },
    async verify() {
      await t.verify();
    },
  };
}

export type MailLog = { info(o: object, msg: string): void; warn(o: object, msg: string): void };

/** At start: says whether email works, instead of finding out at the first invitation. */
export async function checkMailer(mailer: Mailer | null, log: MailLog) {
  if (!(await mailOn(mailer))) return log.info({ ns: "mail" }, "email is off: no SMTP is set");
  try {
    await mailer!.verify();
    log.info({ ns: "mail" }, "smtp ready");
  } catch (e) {
    const { code, responseCode, message } = e as Error & { code?: string; responseCode?: number };
    log.warn({ ns: "mail", smtpCode: code, responseCode, err: message }, "smtp check failed: emails will not go out");
  }
}
/** Never throws: false when there is no mailer or the send failed. What was in the mail is never logged. */
export async function deliver(mailer: Mailer | null, log: MailLog, m: Mail) {
  if (!(await mailOn(mailer))) return false;
  try {
    await mailer!.send(m);
    log.info({ ns: "mail" }, "email sent");
    return true;
  } catch (e) {
    log.warn({ ns: "mail", err: (e as Error).message }, "email failed");
    return false;
  }
}

/** Tests: keeps what was sent (`alerts`: the emails about a new access, which any sign-in sends on its own time); `fail` makes every send throw. */
export function fakeMailer(o: { fail?: boolean } = {}) {
  const sent: Mail[] = [],
    alerts: Mail[] = [];
  const mailer: Mailer = {
    async send(m) {
      if (o.fail) throw new Error("smtp down");
      (m.subject.startsWith("Novo acesso") ? alerts : sent).push(m);
    },
    async verify() {
      if (o.fail) throw new Error("smtp down");
    },
  };
  return { mailer, sent, alerts };
}
