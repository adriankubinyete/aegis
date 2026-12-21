// The console's "Sistema": email (SMTP), the sign-in page links and the feedback webhook. Full access to Aegis only.
import type { FastifyRequest } from "fastify";
import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import { z } from "zod";
import type { AuditService } from "../audit";
import type { AegisPermissionsService } from "../authorization";
import { actorOf } from "../common/auth";
import { AppError, forbidden } from "../common/errors";
import type { Guards } from "../common/guards";
import type { Mailer } from "../common/mailer";
import { op } from "../common/openapi";
import type { UsersService } from "../users";
import { checkTarget } from "../webhooks";
import type { SettingsService } from "./contract";

type App = Parameters<FastifyPluginAsyncZod>[0];
type Deps = {
  settings: SettingsService;
  aegisPerms: AegisPermissionsService;
  audit: AuditService;
  users: UsersService;
  mailer: Mailer | null;
  production: boolean;
};

const https = z
  .string()
  .trim()
  .max(500)
  .url()
  .refine((v) => /^https:\/\//i.test(v), "must start with https://");
const source = z.enum(["console", "env"]).describe("console: saved here, replaces the env; env: the env values");
const settingsDto = z.object({
  smtp: z
    .object({
      host: z.string(),
      port: z.number().int(),
      user: z.string().optional(),
      from: z.string(),
      passwordSet: z.boolean().describe("the password is never returned"),
    })
    .nullable()
    .describe("null: email is off"),
  smtpSource: source,
  links: z.object({ helpUrl: z.string().optional(), privacyUrl: z.string().optional(), source }),
  feedback: z.object({ url: z.string().optional(), source }),
});
const smtpBody = z
  .object({
    host: z.string().trim().min(1).max(255),
    port: z.number().int().min(1).max(65535),
    user: z.string().trim().max(255).optional().describe("empty: no sign-in"),
    password: z.string().max(255).nullable().optional().describe("omitted: keep the one saved here; null or empty: none"),
    from: z.string().trim().min(3).max(320).describe('"Name <address>" or an address'),
  })
  .refine((v) => !!v.user || !v.password, { message: "A password needs a user", path: ["password"] });
const keyParam = z.object({ key: z.enum(["smtp", "links", "feedback"]) });
const WHO = "Full access to Aegis.";

export function settingsRoutes(app: App, d: Deps, g: Guards) {
  const { settings, audit } = d;
  /** the permission, then full access: these settings reach everyone's sign-in */
  const admin = [
    ...g.can("permissions:manage"),
    async (req: FastifyRequest) => {
      if (!(await d.aegisPerms.actor(actorOf(req).userId, null)).admin) throw forbidden("Only full access to Aegis changes the settings");
    },
  ];
  const saved = (req: FastifyRequest, key: string, fields: string[]) =>
    audit.recordFrom(req, { action: "settings.update", targetType: "setting", targetId: key, metadata: { fields } });

  app.get(
    "/admin/settings",
    {
      preHandler: admin,
      schema: op(
        { tag: "Settings", summary: "System settings", description: "What is in use now, and where it comes from.", who: WHO },
        { response: { 200: settingsDto } },
      ),
    },
    () => settings.view(),
  );
  app.put(
    "/admin/settings/smtp",
    {
      preHandler: admin,
      schema: op(
        {
          tag: "Settings",
          summary: "Set the email server",
          description: "Replaces the SMTP_* and MAIL_FROM env values whole, at the next email. The password is sealed.",
          who: WHO,
          audit: "settings.update (the fields, never the password)",
        },
        { body: smtpBody, response: { 200: settingsDto } },
      ),
    },
    async (req) => {
      const { user, password, ...rest } = req.body;
      await settings.setSmtp(actorOf(req).userId, { ...rest, ...(user ? { user } : {}), password: user ? password : null });
      await saved(req, "smtp", Object.keys(req.body));
      return settings.view();
    },
  );
  app.put(
    "/admin/settings/links",
    {
      preHandler: admin,
      schema: op(
        {
          tag: "Settings",
          summary: "Set the sign-in page links",
          description: "Replaces HELP_URL and PRIVACY_URL. A link left out does not show.",
          who: WHO,
          audit: "settings.update",
        },
        { body: z.object({ helpUrl: https.optional(), privacyUrl: https.optional() }), response: { 200: settingsDto } },
      ),
    },
    async (req) => {
      await settings.setLinks(actorOf(req).userId, req.body);
      await saved(req, "links", Object.keys(req.body));
      return settings.view();
    },
  );
  app.put(
    "/admin/settings/feedback",
    {
      preHandler: admin,
      schema: op(
        {
          tag: "Settings",
          summary: "Set the feedback webhook",
          description: "Replaces FEEDBACK_WEBHOOK_URL. In production, an outside https address only.",
          who: WHO,
          audit: "settings.update",
          errors: [422],
        },
        { body: z.object({ url: https }), response: { 200: settingsDto } },
      ),
    },
    async (req) => {
      const why = await checkTarget(req.body.url, d.production);
      if (why) throw new AppError(422, "unprocessable_entity", why);
      await settings.setFeedback(actorOf(req).userId, req.body);
      await saved(req, "feedback", ["url"]);
      return settings.view();
    },
  );
  app.delete(
    "/admin/settings/:key",
    {
      preHandler: admin,
      schema: op(
        {
          tag: "Settings",
          summary: "Back to the env",
          description: "Forgets what was saved here: the env values count again.",
          who: WHO,
          audit: "settings.update (reset)",
        },
        { params: keyParam, response: { 200: settingsDto } },
      ),
    },
    async (req) => {
      const by = actorOf(req).userId,
        k = req.params.key;
      await (k === "smtp" ? settings.setSmtp(by, null) : k === "links" ? settings.setLinks(by, null) : settings.setFeedback(by, null));
      await audit.recordFrom(req, { action: "settings.update", targetType: "setting", targetId: k, metadata: { reset: true } });
      return settings.view();
    },
  );
  app.post(
    "/admin/settings/smtp/test",
    {
      preHandler: admin,
      config: { rateLimit: { max: 5, timeWindow: "1 minute" } },
      schema: op(
        {
          tag: "Settings",
          summary: "Send a test email",
          description: "To your own address only. `502` with the server's answer when it fails.",
          who: `${WHO} 5 a minute.`,
          errors: [409, 429, 502],
        },
        { response: { 204: z.null().describe("no content") } },
      ),
    },
    async (req, reply) => {
      const me = await d.users.mustGet(actorOf(req).userId);
      if (!me.email.includes("@")) throw new AppError(409, "conflict", "Your account has a login name, not an email");
      if (!d.mailer) throw new AppError(409, "mail_unavailable", "Email is not set up");
      try {
        await d.mailer.send({
          to: me.email,
          subject: "Teste do Aegis",
          text: "Este é um e-mail de teste do Aegis. Se chegou, o envio está funcionando.",
        });
      } catch (e) {
        throw new AppError(502, "bad_gateway", (e as Error).message.slice(0, 300));
      }
      return reply.status(204).send(null);
    },
  );
}
