import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import { z } from "zod";
import type { AuditService } from "../audit";
import { type AuthService, cookieOpts, SID_COOKIE } from "../auth";
import { AMR, type Factors, hasFactor, recoveryCodesPage } from "../common/acr";
import { actorOf } from "../common/auth";
import { conflict, notFound } from "../common/errors";
import type { Guards } from "../common/guards";
import { op } from "../common/openapi";
import { redirectDto } from "../common/schemas";
import type { Env } from "../env";
import type { UsersService } from "../users";
import type { TotpService } from "./contract";
import { stepupTotpBody, totpSetupDto } from "./schemas";

export const totpRoutes =
  (
    totp: TotpService,
    auth: AuthService,
    users: UsersService,
    audit: AuditService,
    g: Guards,
    env: Pick<Env, "RATE_LIMIT_MAX">,
    factors: (userId: string) => Promise<Factors>,
    needsSecondFactor: (userId: string) => Promise<boolean>,
  ): FastifyPluginAsyncZod =>
  async (app) => {
    const limit = { rateLimit: { max: env.RATE_LIMIT_MAX, timeWindow: "1 minute" } };
    const tag = "Account security";

    app.post(
      "/me/totp/setup",
      {
        preHandler: g.factors,
        schema: op(
          {
            tag,
            summary: "Set up an authenticator app",
            description:
              "Creates a new TOTP secret (SHA-1, 6 digits, 30 s) bound to this session and returns it as an `otpauth://` URI and a QR code. It is pending until the first code is confirmed with `POST /auth/stepup/totp` in the same session, within 10 minutes.",
            who: "Any authenticated user. Once the user has a second factor, the session must have proven the strongest one (`401 mfa_required` otherwise).",
            errors: [409],
          },
          { response: { 200: totpSetupDto } },
        ),
      },
      async (req) => {
        const a = actorOf(req);
        return totp.setup(await users.mustGet(a.userId), a.sid);
      },
    );

    app.post(
      "/auth/stepup/totp",
      {
        config: limit,
        preHandler: g.account,
        schema: op(
          {
            tag: "Authentication",
            summary: "Step-up: authenticator code",
            description:
              "Checks a code of the enrolled authenticator app, or confirms the enrollment started with `/me/totp/setup` in this session (after the user's first factor, `redirect` points to the recovery codes page). Then upgrades the session: adds `otp` to `amr` (level `urn:aegis:acr:mfa`), resets `auth_time` and rotates the session cookie; the session id does not change. A code is accepted once; 5 wrong codes in a row lock the authenticator for 15 minutes (`429 totp_locked`).",
            who: "Any authenticated user, including a restricted session. Rate limited.",
            audit: "auth.stepup (and totp.enroll on confirmation)",
            errors: [429],
            effects: "Replaces the `__Host-aegis_sid` cookie value.",
          },
          { body: stepupTotpBody, response: { 200: redirectDto } },
        ),
      },
      async (req, reply) => {
        const a = actorOf(req);
        const first = !hasFactor(await factors(a.userId));
        if (await totp.enabled(a.userId)) await totp.verify(a.userId, req.body.code);
        else {
          await totp.confirm({ userId: a.userId, sessionId: a.sid }, req.body.code);
          await audit.recordFrom(req, { action: "totp.enroll", targetType: "user", targetId: a.userId });
        }
        await audit.recordFrom(req, { action: "auth.stepup", metadata: { method: "totp" } });
        const s = await auth.elevate(a.sid, [...AMR.otp]);
        reply.setCookie(SID_COOKIE, s.token, cookieOpts(s.expiresAt));
        const to = first ? recoveryCodesPage(req.body.return_to) : (req.body.return_to ?? "/");
        return { redirect: to, csrfToken: await reply.generateCsrf() };
      },
    );

    app.delete(
      "/me/totp",
      {
        preHandler: g.factors,
        schema: op(
          {
            tag,
            summary: "Remove the authenticator app",
            description: "Deletes the user's authenticator app.",
            who: "The user, with a session that proved the strongest factor they have (`401 mfa_required` otherwise). People with access to Aegis, and members of an org that requires it, cannot remove their last second factor (`409`).",
            audit: "totp.delete",
            errors: [404, 409],
          },
          { response: { 204: z.null().describe("no content") } },
        ),
      },
      async (req, reply) => {
        const userId = actorOf(req).userId;
        const f = await factors(userId);
        if (!f.totp) throw notFound("Authenticator app");
        if (f.passkeys === 0 && (await needsSecondFactor(userId)))
          throw conflict("This account must keep a second factor; add a passkey before removing the authenticator app");
        await totp.remove(userId);
        await audit.recordFrom(req, { action: "totp.delete", targetType: "user", targetId: userId });
        return reply.status(204).send(null);
      },
    );
  };
