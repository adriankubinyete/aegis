import type { AuthenticationResponseJSON, RegistrationResponseJSON } from "@simplewebauthn/server";
import type { FastifyReply, FastifyRequest } from "fastify";
import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import { z } from "zod";
import type { AuditService } from "../audit";
import { type AuthService, cookieOpts, type RememberBrowser, SID_COOKIE } from "../auth";
import { AMR, canManageFactors, type Factors, hasFactor, recoveryCodesPage, usedRecovery } from "../common/acr";
import { actorOf } from "../common/auth";
import { conflict, mfaRequired, notFound } from "../common/errors";
import type { Guards } from "../common/guards";
import { op } from "../common/openapi";
import { originOf } from "../common/origin";
import { idParam, redirectDto } from "../common/schemas";
import type { Env } from "../env";
import type { Metrics } from "../observability";
import type { UsersService } from "../users";
import type { PasskeysService } from "./contract";
import { loginVerifyBody, optionsJson, passkeyDto, registerBody, renameBody, stepupOptions, stepupVerifyBody } from "./schemas";
import { passkeyFailed } from "./service";

const PASSKEY_AMR = [...AMR.passkey];
const reg = (r: unknown) => r as RegistrationResponseJSON;
const asn = (r: unknown) => r as AuthenticationResponseJSON;

export const passkeyRoutes =
  (
    pk: PasskeysService,
    auth: AuthService,
    users: UsersService,
    audit: AuditService,
    metrics: Metrics,
    g: Guards,
    env: Pick<Env, "RATE_LIMIT_MAX">,
    factors: (userId: string) => Promise<Factors>,
    needsSecondFactor: (userId: string) => Promise<boolean>,
    remember: RememberBrowser,
  ): FastifyPluginAsyncZod =>
  async (app) => {
    const limit = { rateLimit: { max: env.RATE_LIMIT_MAX, timeWindow: "1 minute" } };
    /** Step-up confirms an existing passkey, or registers one: the first, or a replacement after a recovery code.
     *  Registering needs a session allowed to add factors (see `canManageFactors`). */
    const stepupMode = async (req: FastifyRequest) => {
      const a = actorOf(req);
      const f = await factors(a.userId);
      if (f.passkeys > 0 && !usedRecovery(a.amr)) return { mode: "authenticate" as const, first: false };
      if (!canManageFactors(a.amr, f)) throw mfaRequired();
      return { mode: "register" as const, first: !hasFactor(f) };
    };
    const bindOf = (req: FastifyRequest) => {
      const a = actorOf(req);
      return { userId: a.userId, sessionId: a.sid };
    };
    const done = async (reply: FastifyReply, s: { token: string; expiresAt: Date }, to?: string) => {
      reply.setCookie(SID_COOKIE, s.token, cookieOpts(s.expiresAt));
      return { redirect: to ?? "/", csrfToken: await reply.generateCsrf() };
    };

    // ---- passwordless sign-in (discoverable credential)
    app.post(
      "/auth/passkey/options",
      {
        config: limit,
        schema: op(
          {
            tag: "Authentication",
            summary: "Passkey sign-in: options",
            description: "Starts a discoverable passkey sign-in. Returns WebAuthn request options with a single-use challenge (5 minutes).",
            who: "Anyone (the Aegis login page). Rate limited.",
            auth: "none",
            errors: [429],
          },
          { response: { 200: optionsJson } },
        ),
      },
      () => pk.authenticationOptions("login"),
    );

    app.post(
      "/auth/passkey/verify",
      {
        config: limit,
        preHandler: g.csrf,
        schema: op(
          {
            tag: "Authentication",
            summary: "Passkey sign-in: verify",
            description:
              "Verifies the assertion and starts a session authenticated with a passkey (`amr` = `hwk`, `user`; `acr` = `urn:aegis:acr:mfa`). Replaces any session the browser had. Send the `x-csrf-token` from the login page.",
            who: "Anyone (the Aegis login page). Rate limited.",
            audit: "auth.login / auth.login_failed",
            auth: "none",
            errors: [403, 429],
            effects: "Sets `__Host-aegis_sid`.",
          },
          { body: loginVerifyBody, response: { 200: redirectDto } },
        ),
      },
      async (req, reply) => {
        const userId = await pk.authenticate("login", asn(req.body.response)).catch(async (e) => {
          metrics.logins.inc({ method: "passkey", result: "bad_credentials" });
          await audit.record({ action: "auth.login_failed", requestId: req.id, metadata: { method: "passkey", ...originOf(req) } });
          throw e;
        });
        const user = await users.byId(userId);
        if (user?.status !== "ACTIVE") {
          metrics.logins.inc({ method: "passkey", result: "suspended" });
          throw passkeyFailed();
        }
        metrics.logins.inc({ method: "passkey", result: "success" });
        await audit.record({ action: "auth.login", actorId: userId, requestId: req.id, metadata: { method: "passkey", ...originOf(req) } });
        const s = await auth.createSession(userId, PASSKEY_AMR, req.cookies[SID_COOKIE]);
        remember(req, reply, userId, req.body.return_to);
        return done(reply, s, req.body.return_to);
      },
    );

    // ---- step-up: a password session confirms with a passkey, or enrolls its first one (page: GET /login/stepup)
    app.post(
      "/auth/stepup/options",
      {
        preHandler: g.account,
        schema: op(
          {
            tag: "Authentication",
            summary: "Step-up: options",
            description:
              "For the current session: authentication options bound to the user's passkeys, or registration options when the user has none (first passkey) or the session used a recovery code (replacement). Enrolling needs a session allowed to add factors: a user with an authenticator app must confirm a code first (`401 mfa_required`).",
            who: "Any authenticated user, including a restricted session.",
          },
          { response: { 200: stepupOptions } },
        ),
      },
      async (req) => {
        const a = actorOf(req);
        if ((await stepupMode(req)).mode === "authenticate")
          return { mode: "authenticate" as const, options: await pk.authenticationOptions("stepup", bindOf(req)) };
        return { mode: "register" as const, options: await pk.registrationOptions(await users.mustGet(a.userId), a.sid) };
      },
    );

    app.post(
      "/auth/stepup/verify",
      {
        config: limit,
        preHandler: g.account,
        schema: op(
          {
            tag: "Authentication",
            summary: "Step-up: verify",
            description:
              "Verifies the assertion (or registers the passkey) and upgrades the current session: adds `hwk` and `user` to `amr`, resets `auth_time` and rotates the session cookie. The session id (`sid`) does not change. After the user's first factor, `redirect` points to the page that shows the recovery codes.",
            who: "Any authenticated user, including a restricted session. Rate limited.",
            audit: "auth.stepup (and passkey.register on enrollment)",
            errors: [409, 429],
            effects: "Replaces the `__Host-aegis_sid` cookie value.",
          },
          { body: stepupVerifyBody, response: { 200: redirectDto } },
        ),
      },
      async (req, reply) => {
        const bind = bindOf(req);
        const step = await stepupMode(req);
        if (step.mode === "register") {
          const p = await pk.register(bind, reg(req.body.response), req.body.label ?? "Passkey");
          await audit.recordFrom(req, { action: "passkey.register", targetType: "passkey", targetId: p.id });
        } else await pk.authenticate("stepup", asn(req.body.response), bind);
        await audit.recordFrom(req, { action: "auth.stepup", metadata: { method: "passkey" } });
        const to = step.first ? recoveryCodesPage(req.body.return_to) : req.body.return_to;
        return done(reply, await auth.elevate(bind.sessionId, PASSKEY_AMR), to);
      },
    );

    // ---- self-service passkey management
    const tag = "Account security";
    app.get(
      "/me/passkeys",
      {
        preHandler: g.account,
        schema: op(
          {
            tag,
            summary: "List my passkeys",
            description: "The signed-in user's passkeys. Public keys are never returned.",
            who: "Any authenticated user.",
          },
          { response: { 200: z.array(passkeyDto) } },
        ),
      },
      (req) => pk.list(actorOf(req).userId),
    );

    app.post(
      "/me/passkeys/options",
      {
        preHandler: g.factors,
        schema: op(
          {
            tag,
            summary: "Add a passkey: options",
            description: "Registration options (resident key, user verification required) excluding the user's existing passkeys.",
            who: "Any authenticated user. Once the user has a second factor, the session must have proven the strongest one: a passkey if they have one, else an authenticator code (`401 mfa_required` otherwise).",
          },
          { response: { 200: optionsJson } },
        ),
      },
      async (req) => pk.registrationOptions(await users.mustGet(actorOf(req).userId), actorOf(req).sid),
    );

    app.post(
      "/me/passkeys",
      {
        config: limit,
        preHandler: g.factors,
        schema: op(
          {
            tag,
            summary: "Add a passkey",
            description:
              "Verifies the attestation response for the challenge from `/me/passkeys/options`, stores the passkey and upgrades the session with it (`hwk`, rotates the session cookie).",
            who: "Same as the options call. Rate limited.",
            audit: "passkey.register",
            errors: [409, 429],
          },
          { body: registerBody, response: { 201: passkeyDto } },
        ),
      },
      async (req, reply) => {
        const p = await pk.register(bindOf(req), reg(req.body.response), req.body.label);
        await audit.recordFrom(req, { action: "passkey.register", targetType: "passkey", targetId: p.id });
        // the new passkey is now a factor: without this, the user's next request would hit the MFA gate
        const s = await auth.elevate(bindOf(req).sessionId, PASSKEY_AMR);
        reply.setCookie(SID_COOKIE, s.token, cookieOpts(s.expiresAt));
        return reply.status(201).send(p);
      },
    );

    app.patch(
      "/me/passkeys/:id",
      {
        preHandler: g.account,
        schema: op(
          {
            tag,
            summary: "Rename a passkey",
            description: "Changes the label of one of the user's passkeys.",
            who: "The passkey's owner.",
            errors: [404],
          },
          { params: idParam, body: renameBody, response: { 200: passkeyDto } },
        ),
      },
      (req) => pk.rename(actorOf(req).userId, req.params.id, req.body.label),
    );

    app.delete(
      "/me/passkeys/:id",
      {
        preHandler: g.factors,
        schema: op(
          {
            tag,
            summary: "Remove a passkey",
            description: "Deletes one of the user's passkeys. Requires a session authenticated with a passkey.",
            who: "The passkey's owner, signed in with a passkey (`401 mfa_required` otherwise). People with access to Aegis, and members of an org that requires it, cannot remove their last second factor (`409`).",
            audit: "passkey.delete",
            errors: [404, 409],
          },
          { params: idParam, response: { 204: z.null().describe("no content") } },
        ),
      },
      async (req, reply) => {
        const userId = actorOf(req).userId;
        // without any factor someone who must have one falls back to enroll-on-password, which would let a password holder enroll their own
        const mine = await pk.list(userId);
        if (!mine.some((p) => p.id === req.params.id)) throw notFound("Passkey");
        const f = await factors(userId);
        if (f.passkeys === 1 && !f.totp && (await needsSecondFactor(userId)))
          throw conflict("This account must keep a second factor; add another before removing this one");
        await pk.remove(userId, req.params.id);
        await audit.recordFrom(req, { action: "passkey.delete", targetType: "passkey", targetId: req.params.id });
        return reply.status(204).send(null);
      },
    );
  };
