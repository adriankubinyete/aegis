import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import type { AuditService } from "../audit";
import { type AuthService, cookieOpts, SID_COOKIE } from "../auth";
import { AMR, type Factors, hasFactor } from "../common/acr";
import { actorOf } from "../common/auth";
import { conflict } from "../common/errors";
import type { Guards } from "../common/guards";
import { op } from "../common/openapi";
import { originOf } from "../common/origin";
import { redirectDto } from "../common/schemas";
import type { Env } from "../env";
import type { RecoveryCodesService } from "./contract";
import { codesDto, pageQuery, recoveryBody, remainingDto } from "./schemas";

export const recoveryRoutes =
  (
    rc: RecoveryCodesService,
    auth: AuthService,
    audit: AuditService,
    g: Guards,
    env: Pick<Env, "RATE_LIMIT_MAX">,
    factors: (userId: string) => Promise<Factors>,
  ): FastifyPluginAsyncZod =>
  async (app) => {
    const limit = { rateLimit: { max: env.RATE_LIMIT_MAX, timeWindow: "1 minute" } };
    const tag = "Account security";

    // shown right after the first factor is enrolled at step-up (the script generates the codes on load)
    app.get("/login/recovery-codes", { schema: { hide: true, querystring: pageQuery } }, async (req, reply) => {
      const s = await auth.resolve(req.cookies[SID_COOKIE]);
      if (!s) return reply.redirect(`/login?return_to=${encodeURIComponent(req.url)}`, 303);
      return reply.view("recovery.eta", { csrf: await reply.generateCsrf(), returnTo: req.query.return_to ?? "/" });
    });

    app.get(
      "/me/recovery-codes",
      {
        preHandler: g.account,
        schema: op(
          {
            tag,
            summary: "Recovery codes left",
            description: "How many unused recovery codes the user has.",
            who: "Any authenticated user.",
          },
          { response: { 200: remainingDto } },
        ),
      },
      async (req) => ({ remaining: await rc.remaining(actorOf(req).userId) }),
    );

    app.post(
      "/me/recovery-codes",
      {
        preHandler: g.factors,
        schema: op(
          {
            tag,
            summary: "Generate recovery codes",
            description:
              "Creates 10 new single-use recovery codes and invalidates the previous ones. This response is the only time they are visible. Each code signs in at level `mfa` (amr `rec`) and allows replacing lost factors.",
            who: "A user with a second factor, with a session that proved the strongest one (`401 mfa_required` otherwise). `409` without any factor.",
            audit: "recovery.generate",
            errors: [409],
          },
          { response: { 200: codesDto } },
        ),
      },
      async (req) => {
        const userId = actorOf(req).userId;
        if (!hasFactor(await factors(userId))) throw conflict("Set up a passkey or an authenticator app first");
        const codes = await rc.generate(userId);
        await audit.recordFrom(req, { action: "recovery.generate", targetType: "user", targetId: userId });
        return { codes };
      },
    );

    app.post(
      "/auth/stepup/recovery",
      {
        config: limit,
        preHandler: g.account,
        schema: op(
          {
            tag: "Authentication",
            summary: "Step-up: recovery code",
            description:
              "Consumes one recovery code and upgrades the session: adds `rec` to `amr` (level `urn:aegis:acr:mfa`), resets `auth_time` and rotates the session cookie. A `rec` session may remove and add factors, so the user can replace the lost one.",
            who: "Any authenticated user, including a restricted session. Rate limited.",
            audit: "recovery.used (metadata: codes left)",
            errors: [429],
            effects: "Replaces the `__Host-aegis_sid` cookie value.",
          },
          { body: recoveryBody, response: { 200: redirectDto } },
        ),
      },
      async (req, reply) => {
        const a = actorOf(req);
        await rc.use(a.userId, req.body.code);
        await audit.recordFrom(req, { action: "recovery.used", metadata: { remaining: await rc.remaining(a.userId), ...originOf(req) } });
        const s = await auth.elevate(a.sid, [...AMR.recovery]);
        reply.setCookie(SID_COOKIE, s.token, cookieOpts(s.expiresAt));
        return { redirect: req.body.return_to ?? "/", csrfToken: await reply.generateCsrf() };
      },
    );
  };
