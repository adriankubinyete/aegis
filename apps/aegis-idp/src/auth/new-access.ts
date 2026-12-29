import type { FastifyReply, FastifyRequest } from "fastify";
import { type Brand, clientIdOf } from "../common/brand";
import { KNOWN_COOKIE, KNOWN_MS, type KnownBrowser } from "../common/known-browser";
import { deliver, type Mailer } from "../common/mailer";
import { deviceName, originOf } from "../common/origin";
import type { UsersService } from "../users";
import { cookieOpts } from "./cookies";

type Deps = {
  known: KnownBrowser;
  users: UsersService;
  mailer: Mailer | null;
  issuer: string;
  brandOf: (clientId: string | null) => Promise<Brand | null>;
};
const when = new Intl.DateTimeFormat("pt-BR", { dateStyle: "short", timeStyle: "short", timeZone: "America/Sao_Paulo" });

/**
 * Call at each sign-in (password, Google, passkey), before a second factor: a right password in a strange browser is what
 * the person must hear about. Marks the browser, and emails the person when it was not marked as theirs.
 */
export function rememberBrowser(d: Deps) {
  const warn = async (req: FastifyRequest, userId: string, returnTo: string, at: Date) => {
    const { email } = await d.users.mustGet(userId);
    if (!email.includes("@")) return; // a login that is a plain name (the seed's) has no mailbox
    const app = await d.brandOf(clientIdOf(returnTo));
    const name = app?.color ? app.name : "Aegis";
    const { ip, userAgent } = originOf(req);
    await deliver(d.mailer, req.log, {
      to: email,
      ...(app?.color ? { fromName: app.name } : {}),
      subject: `Novo acesso à sua conta: ${name}`,
      text: `Alguém entrou na sua conta por um navegador novo.

Quando: ${when.format(at)} (horário de Brasília)
Onde: ${deviceName(userAgent)}, IP ${ip}

Se foi você, não precisa fazer nada.

Se não foi você, troque sua senha agora. A troca também encerra os acessos abertos:
${d.issuer}/forgot${app ? `?app=${app.clientId}` : ""}

Depois, avise um administrador.`,
    });
  };
  return (req: FastifyRequest, reply: FastifyReply, userId: string, returnTo = "/") => {
    const cookie = req.cookies[KNOWN_COOKIE];
    reply.setCookie(KNOWN_COOKIE, d.known.issue(cookie, userId), cookieOpts(new Date(Date.now() + KNOWN_MS)));
    if (d.known.is(cookie, userId)) return;
    // not awaited: a slow or broken mail server never holds a sign-in
    warn(req, userId, returnTo, new Date()).catch((e) =>
      req.log.warn({ ns: "mail", err: (e as Error).message }, "new access email failed"),
    );
  };
}
export type RememberBrowser = ReturnType<typeof rememberBrowser>;
