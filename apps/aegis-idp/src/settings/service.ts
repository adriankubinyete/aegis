// Settings changed in the console. Each one ("smtp", "links", "feedback"), when it is in the database, replaces its
// env values WHOLE: a host typed in the console never goes out with the env's password.
import { type Cache, cached } from "../common/cache";
import { type Mail, type Mailer, smtpMailer } from "../common/mailer";
import type { sealer } from "../common/seal";
import type { Db } from "../database";
import type { Env } from "../env";
import type { Links, SettingsService, Smtp, Source } from "./contract";

type Stored = { smtp?: Omit<Smtp, "password"> & { passwordEnc?: string }; links?: Links; feedback?: { url: string } };
type Sealer = ReturnType<typeof sealer>;
type EnvPart = Pick<
  Env,
  "SMTP_HOST" | "SMTP_PORT" | "SMTP_USER" | "SMTP_PASSWORD" | "MAIL_FROM" | "HELP_URL" | "PRIVACY_URL" | "FEEDBACK_WEBHOOK_URL"
>;

const KEY = "settings:v1";
/** how old the links the pages show may be on another instance */
const LINKS_FRESH_MS = 30_000;

export class PrismaSettingsService implements SettingsService {
  constructor(
    private db: Db,
    private cache: Cache,
    private seal: Sealer,
    private env: EnvPart,
  ) {
    this.shown = { v: { helpUrl: env.HELP_URL, privacyUrl: env.PRIVACY_URL }, at: 0 };
  }
  /** the env's links until the first read */
  private shown: { v: Links; at: number };

  /** every row, as stored (secrets still sealed) */
  private stored(): Promise<Stored> {
    return cached(
      this.cache,
      KEY,
      async () => Object.fromEntries((await this.db.systemSetting.findMany()).map((r) => [r.key, r.value])) as Stored,
      { keepEmpty: true },
    );
  }
  private async write(key: keyof Stored, value: object | null, actorId: string) {
    if (value)
      await this.db.systemSetting.upsert({
        where: { key },
        create: { key, value, updatedById: actorId },
        update: { value, updatedById: actorId },
      });
    else await this.db.systemSetting.deleteMany({ where: { key } });
    await this.cache.del(KEY);
  }

  /** the SMTP in use, password unsealed; null = email is off */
  async smtp(): Promise<(Smtp & { source: Source }) | null> {
    const s = (await this.stored()).smtp;
    if (s) {
      const { passwordEnc, ...rest } = s;
      return { ...rest, ...(passwordEnc ? { password: await this.seal.unseal(passwordEnc) } : {}), source: "console" };
    }
    const e = this.env;
    if (!e.SMTP_HOST || !e.MAIL_FROM) return null;
    return { host: e.SMTP_HOST, port: e.SMTP_PORT, user: e.SMTP_USER, password: e.SMTP_PASSWORD, from: e.MAIL_FROM, source: "env" };
  }
  async links(): Promise<Links & { source: Source }> {
    const l = (await this.stored()).links;
    const v = l
      ? { ...l, source: "console" as const }
      : { helpUrl: this.env.HELP_URL, privacyUrl: this.env.PRIVACY_URL, source: "env" as const };
    this.shown = { v, at: Date.now() };
    return v;
  }
  /** For the page templates, which cannot wait: the last links read, refreshed in the background when old. */
  linksNow(): Links {
    if (Date.now() - this.shown.at > LINKS_FRESH_MS) {
      this.shown.at = Date.now(); // one refresh at a time
      void this.links().catch(() => undefined);
    }
    return this.shown.v;
  }
  async feedback(): Promise<{ url?: string; source: Source }> {
    const f = (await this.stored()).feedback;
    return f ? { url: f.url, source: "console" } : { url: this.env.FEEDBACK_WEBHOOK_URL, source: "env" };
  }

  /** for the console: never the password, only whether there is one */
  async view() {
    const smtp = await this.smtp();
    return {
      smtp: smtp ? { host: smtp.host, port: smtp.port, user: smtp.user, from: smtp.from, passwordSet: !!smtp.password } : null,
      smtpSource: smtp?.source ?? ("env" as Source),
      links: await this.links(),
      feedback: await this.feedback(),
    };
  }

  /** null: back to the env. `password` undefined keeps the one saved in the console, if any */
  async setSmtp(actorId: string, v: (Omit<Smtp, "password"> & { password?: string | null }) | null) {
    if (!v) return this.write("smtp", null, actorId);
    const before = (await this.stored()).smtp;
    const { password, ...rest } = v;
    // undefined keeps the password in use: the console's, or else the env's (one field changed over the env's block)
    const keep = before ? before.passwordEnc : this.env.SMTP_PASSWORD && (await this.seal.seal(this.env.SMTP_PASSWORD));
    const passwordEnc = password === undefined ? keep : password ? await this.seal.seal(password) : undefined;
    await this.write("smtp", { ...rest, ...(passwordEnc ? { passwordEnc } : {}) }, actorId);
  }
  async setLinks(actorId: string, v: Links | null) {
    await this.write("links", v, actorId);
    await this.links();
  }
  setFeedback(actorId: string, v: { url: string } | null) {
    return this.write("feedback", v, actorId);
  }
}

/** The mailer the app uses: it reads the SMTP at each send, and builds a new connection only when it changes. */
export function liveMailer(settings: SettingsService, requireTls: boolean): Mailer {
  let last: { key: string; m: Mailer } | undefined;
  const current = async () => {
    const s = await settings.smtp();
    if (!s) return null;
    const key = JSON.stringify(s);
    if (last?.key !== key) last = { key, m: smtpMailer({ ...s, requireTls }) };
    return last.m;
  };
  return {
    enabled: async () => (await settings.smtp()) !== null,
    async send(m: Mail) {
      const t = await current();
      if (!t) throw new Error("email is off");
      await t.send(m);
    },
    async verify() {
      const t = await current();
      if (!t) throw new Error("email is off");
      await t.verify();
    },
  };
}
