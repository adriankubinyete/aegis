import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import { z } from "zod";
import type { AuditService } from "../audit";
import { actorOf } from "../common/auth";
import { AppError, unauthorized } from "../common/errors";
import type { Guards } from "../common/guards";
import { op } from "../common/openapi";
import type { Env } from "../env";
import type { UsersService } from "../users";
import { type AuthService, SID_COOKIE } from "./contract";
import { loginForm, loginQuery, sessionBody, sessionDto } from "./schemas";

export type MfaState = { required: boolean; satisfied: boolean; passkeys: number };

export const cookieOpts = (expires?: Date) => ({ httpOnly: true, secure: true, sameSite: "lax" as const, path: "/", expires });

export const authRoutes =
  (
    auth: AuthService,
    users: UsersService,
    audit: AuditService,
    g: Guards,
    env: Pick<Env, "RATE_LIMIT_MAX">,
    mfaState: (userId: string, amr: string[]) => Promise<MfaState>,
  ): FastifyPluginAsyncZod =>
  async (app) => {
    const limit = { rateLimit: { max: env.RATE_LIMIT_MAX, timeWindow: "1 minute" } };

    // ---- SSR login (browser flow used by /authorize)
    app.get("/login", { schema: { hide: true, querystring: loginQuery } }, async (req, reply) =>
      reply.view("login.eta", { csrf: await reply.generateCsrf(), returnTo: req.query.return_to ?? "/", error: null }),
    );

    app.post("/login", { schema: { hide: true, body: loginForm }, config: limit, preHandler: g.csrf }, async (req, reply) => {
      const r = await auth.loginWithPassword(req.body.email, req.body.password);
      if ("error" in r) {
        await audit.record({ action: "auth.login_failed", requestId: req.id, metadata: { reason: r.error } });
        const error = r.error === "mfa_required" ? "This account must sign in with a passkey." : "Invalid email or password";
        return reply
          .status(r.error === "mfa_required" ? 403 : 401)
          .view("login.eta", { csrf: await reply.generateCsrf(), returnTo: req.body.return_to ?? "/", error });
      }
      await audit.record({ action: "auth.login", actorId: r.user.id, requestId: req.id, metadata: { method: "password" } });
      return reply.setCookie(SID_COOKIE, r.token, cookieOpts(r.expiresAt)).redirect(req.body.return_to ?? "/", 303);
    });

    // ---- JSON session for the Management API (console / scripts)
    app.post(
      "/admin/session",
      {
        schema: op(
          {
            tag: "Session",
            summary: "Sign in (email + password)",
            description:
              "Creates a management session. Sets `__Host-aegis_sid` and returns the `csrfToken` to send as `x-csrf-token` on unsafe requests. A **platform member** who has a passkey gets `403 mfa_required` and must sign in with the passkey. A platform member without a passkey gets a restricted session (`mfa.required` and not `mfa.satisfied`): it can only register a first passkey (`/login/stepup`); every other route answers `401 mfa_required`.",
            who: "Anyone with valid credentials. Rate limited. The response is identical for unknown accounts and wrong passwords.",
            audit: "auth.login / auth.login_failed",
            auth: "none",
            errors: [401, 403, 429],
          },
          { body: sessionBody, response: { 200: sessionDto } },
        ),
        config: limit,
      },
      async (req, reply) => {
        const r = await auth.loginWithPassword(req.body.email, req.body.password);
        if ("error" in r) {
          await audit.record({ action: "auth.login_failed", requestId: req.id, metadata: { reason: r.error } });
          if (r.error === "mfa_required") throw new AppError(403, "mfa_required", "This account must sign in with a passkey");
          throw unauthorized("Invalid email or password");
        }
        await audit.record({ action: "auth.login", actorId: r.user.id, requestId: req.id, metadata: { method: "password" } });
        reply.setCookie(SID_COOKIE, r.token, cookieOpts(r.expiresAt));
        return {
          userId: r.user.id,
          email: r.user.email,
          name: r.user.name,
          csrfToken: await reply.generateCsrf(),
          mfa: await mfaState(r.user.id, ["pwd"]),
        };
      },
    );
    app.get(
      "/admin/session",
      {
        preHandler: g.account,
        schema: op(
          {
            tag: "Session",
            summary: "Current session",
            description: "Returns the signed-in user, its MFA state and a fresh CSRF token. Works for restricted sessions too.",
            who: "Any authenticated user.",
          },
          { response: { 200: sessionDto } },
        ),
      },
      async (req, reply) => {
        const a = actorOf(req),
          u = await users.mustGet(a.userId);
        return { userId: u.id, email: u.email, name: u.name, csrfToken: await reply.generateCsrf(), mfa: await mfaState(u.id, a.amr) };
      },
    );
    app.delete(
      "/admin/session",
      {
        preHandler: g.account,
        schema: op(
          {
            tag: "Session",
            summary: "Sign out",
            description: "Revokes the current session and clears the cookie.",
            who: "Any authenticated user.",
            effects: "The session is revoked server-side; refresh tokens are unaffected.",
          },
          { response: { 204: z.null().describe("no content") } },
        ),
      },
      async (req, reply) => {
        await auth.revokeSession(actorOf(req).sid);
        return reply.clearCookie(SID_COOKIE, { path: "/" }).status(204).send(null);
      },
    );
  };
