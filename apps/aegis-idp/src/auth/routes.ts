import type { FastifyReply, FastifyRequest } from "fastify";
import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import { z } from "zod";
import type { AuditService } from "../audit";
import { AMR, atLeast, canManageFactors, hasFactor, onlyGoogle, recoveryCodesPage, usedRecovery } from "../common/acr";
import { actorOf } from "../common/auth";
import { withoutPickedOrg } from "../common/brand";
import { AppError, notFound, unauthorized } from "../common/errors";
import type { Guards, Hook } from "../common/guards";
import { KNOWN_COOKIE } from "../common/known-browser";
import { op } from "../common/openapi";
import { originOf } from "../common/origin";
import type { Sites } from "../common/sites";
import type { Env } from "../env";
import type { UsersService } from "../users";
import { type AuthService, CONSOLE_COOKIE, type PasswordLogin, SID_COOKIE } from "./contract";
import { cookieOpts } from "./cookies";
import type { RememberBrowser } from "./new-access";
import {
  addFactorParams,
  addFactorQuery,
  consoleQuery,
  exchangeBody,
  exchangeDto,
  loginForm,
  loginQuery,
  sessionBody,
  sessionDto,
  stepupQuery,
} from "./schemas";

/** `required`: the user may not use a password-only session (has a factor, or is in an org that demands one); `satisfied`: this session is at level mfa or above. */
export type MfaState = { required: boolean; satisfied: boolean; passkeys: number; totp: boolean; recoveryCodes: number };

/** What the step-up page offers. A passkey: confirm one, or register one if this session may add factors (first one, or a
 *  replacement after a recovery code). A code: confirm the enrolled app (unless a passkey is asked for and exists), or
 *  enroll one when the user has no factor at all. A recovery code: whenever codes are left and none was used yet. */
export const stepupChoices = (m: MfaState, amr: readonly string[], phr: boolean) => {
  const rec = usedRecovery(amr);
  const passkey = m.passkeys > 0 && !rec ? "authenticate" : canManageFactors(amr, m) ? "register" : null;
  const recovery = m.recoveryCodes > 0 && !rec;
  if (m.totp) return { passkey, recovery, totp: !atLeast(amr, "mfa") && !(phr && m.passkeys > 0) ? "verify" : null };
  return { passkey, recovery, totp: !hasFactor(m) && !phr ? "enroll" : null };
};

/** page text (pt-BR) for a trip to Google that did not end in a sign-in */
const GOOGLE_ERROR: Record<string, string> = {
  failed: "Não foi possível entrar com o Google. Tente de novo.",
  unknown: "Não há uma conta ativa com esse e-mail do Google. Peça acesso a um administrador.",
  taken: "Essa conta está conectada a outra conta do Google. Entre com a senha.",
};

type Notice = { tone: "ok" | "info" | "bad"; text: string };
/** why the person is on /login, over the form */
const REASON: Record<"out" | "expired", Notice> = {
  out: { tone: "ok", text: "Você saiu da sua conta." },
  expired: { tone: "info", text: "Sua sessão expirou. Entre de novo para continuar de onde parou." },
};

const noticeOf = (google: string | undefined, reason: keyof typeof REASON | undefined): Notice | null => {
  const failed = GOOGLE_ERROR[google ?? ""];
  return failed ? { tone: "bad", text: failed } : reason ? REASON[reason] : null;
};

/** What the "add a way to sign in" page shows; null when there is nothing to add. */
const addFactorPage = (factor: "passkey" | "totp" | "google", back: string, m: MfaState) => {
  if (factor === "totp" && m.totp) return null;
  const done = `${back}${back.includes("?") ? "&" : "?"}done=${factor}`;
  // the authenticator's own answer says where to go next (the recovery codes, after a first factor)
  return { factor, back, returnTo: factor === "passkey" && !hasFactor(m) ? recoveryCodesPage(done) : done };
};

/** for the greeting in the console: how the person just signed in */
const methodOf = (amr: readonly string[]) =>
  amr.includes("hwk")
    ? ("passkey" as const)
    : amr.includes("rec")
      ? ("recovery" as const)
      : amr.includes("otp")
        ? ("totp" as const)
        : onlyGoogle(amr)
          ? ("google" as const)
          : ("password" as const);
const JUST_NOW = 2 * 60_000;

export const authRoutes =
  (
    auth: AuthService,
    users: UsersService,
    audit: AuditService,
    g: Guards,
    env: Pick<Env, "RATE_LIMIT_MAX">,
    mfaState: (userId: string, amr: readonly string[]) => Promise<MfaState>,
    /** The application a `return_to` leads to (`/authorize?client_id=...`), for "to continue to <app>". */
    appNameFor: (returnTo: string) => Promise<{ name: string; iconUrl: string | null; googleLogin: boolean } | null>,
    mailEnabled: () => Promise<boolean>,
    feedbackEnabled: () => Promise<boolean>,
    google: {
      enabled: boolean;
      cookie: string;
      pending: (cookie: string | undefined) => Promise<{ email: string } | null>;
      confirm: (cookie: string | undefined, userId: string) => Promise<boolean>;
    },
    /** the address this person may not use the console from, or null */
    refusedIp: (userId: string, ip: string) => Promise<string | null>,
    sites: Sites,
    remember: RememberBrowser,
    endSession: (sid: string) => Promise<void>,
  ): FastifyPluginAsyncZod =>
  async (app) => {
    const limit = { rateLimit: { max: env.RATE_LIMIT_MAX, timeWindow: "1 minute" } };

    const browserOf = (req: FastifyRequest) => ({ current: req.cookies[SID_COOKIE], known: req.cookies[KNOWN_COOKIE] });
    const signedIn = (req: FastifyRequest, reply: FastifyReply, r: Extract<PasswordLogin, { user: unknown }>, returnTo?: string) => {
      reply.setCookie(SID_COOKIE, r.token, cookieOpts(r.expiresAt));
      remember(req, reply, r.user.id, returnTo);
    };
    const recordLogin = (req: FastifyRequest, userId: string) =>
      audit.record({ action: "auth.login", actorId: userId, requestId: req.id, metadata: { method: "password", ...originOf(req) } });
    /** which account was tried and from where; what was typed is never kept */
    const recordFailure = (req: FastifyRequest, r: Extract<PasswordLogin, { error: string }>) =>
      audit.record({
        action: "auth.login_failed",
        ...(r.userId ? { targetType: "user", targetId: r.userId } : {}),
        requestId: req.id,
        metadata: { reason: r.error, ...originOf(req) },
      });
    const tooMany = () => new AppError(429, "login_wait", "Too many wrong passwords for this email. Wait a few minutes and try again");
    /** a form of another site can post anything but JSON without asking first: it must not sign this browser in */
    const jsonOnly: Hook = async (req) => {
      if (!/^application\/json\b/i.test(req.headers["content-type"] ?? "")) throw new AppError(415, "json_only", "Send application/json");
    };

    // ---- SSR login (browser flow used by /authorize)
    /** An application asked the signed-in person to confirm who they are: their email, to fill in. */
    const confirming = async (req: FastifyRequest) => {
      const s = await auth.resolve(req.cookies[SID_COOKIE]);
      return s && { email: (await users.mustGet(s.userId)).email, byGoogle: onlyGoogle(s.amr) };
    };
    type Page = { returnTo: string; error: string | null; connect: boolean; notice?: Notice | null };
    const loginPage = async (req: FastifyRequest, reply: FastifyReply, p: Page) => {
      const asked = new URL(p.returnTo, "http://x").searchParams.has("auth_after");
      const pending = p.connect ? await google.pending(req.cookies[google.cookie]) : null;
      const target = await appNameFor(p.returnTo); // null = Aegis itself: no subtitle, the logo says it
      return {
        csrf: await reply.generateCsrf(),
        returnTo: p.returnTo,
        app: target,
        error: p.error,
        notice: p.notice ?? null,
        confirm: asked && !pending ? await confirming(req) : null,
        connect: pending?.email ?? null,
        google: google.enabled && !asked && target?.googleLogin !== false,
      };
    };
    app.get("/login", { schema: { hide: true, querystring: loginQuery } }, async (req, reply) =>
      reply.view(
        "login.eta",
        await loginPage(req, reply, {
          returnTo: req.query.return_to ?? "/",
          error: null,
          notice: noticeOf(req.query.google, req.query.reason),
          connect: req.query.google === "confirm",
        }),
      ),
    );

    /** Google answered before, and the password just proved that the account is theirs. */
    const connectGoogle = async (req: FastifyRequest, reply: FastifyReply, userId: string) => {
      if (await google.confirm(req.cookies[google.cookie], userId))
        await audit.record({ action: "user.google_link", actorId: userId, targetType: "user", targetId: userId, requestId: req.id });
      reply.clearCookie(google.cookie, { path: "/" });
    };
    const refuse = async (
      req: FastifyRequest,
      reply: FastifyReply,
      why: "bad_credentials" | "wait",
      { wantsJson, ...p }: { returnTo: string; wantsJson: boolean; connect: boolean },
    ) => {
      if (why === "wait") {
        if (wantsJson) throw tooMany();
        req.logError = { error: "login_wait" };
        const error = "Muitas senhas erradas para esta conta. Aguarde alguns minutos e tente de novo.";
        return reply.status(429).view("login.eta", await loginPage(req, reply, { ...p, error }));
      }
      req.logError = { error: "invalid_credentials" };
      const error = { code: "invalid_credentials", message: "Invalid email or password", requestId: req.id };
      if (wantsJson) return reply.status(401).send({ error });
      // page text (pt-BR); the JSON API stays in English
      return reply.status(401).view("login.eta", await loginPage(req, reply, { ...p, error: "Usuário ou senha incorretos." }));
    };
    app.post("/login", { schema: { hide: true, body: loginForm }, config: limit, preHandler: g.csrf }, async (req, reply) => {
      const r = await auth.loginWithPassword(req.body.email, req.body.password, browserOf(req));
      const returnTo = req.body.return_to ?? "/";
      // the page script (login.js) asks for JSON to show loading/success/error toasts and then follows the redirect
      // itself; it must never follow it through fetch (an /authorize redirect would spend the client's one-time code)
      const wantsJson = String(req.headers.accept ?? "").includes("application/json");
      if (r.error) {
        await recordFailure(req, r);
        return refuse(req, reply, r.error, { returnTo, wantsJson, connect: !!req.body.google });
      }
      await recordLogin(req, r.user.id);
      if (req.body.google) await connectGoogle(req, reply, r.user.id);
      signedIn(req, reply, r, returnTo);
      const mfa = await mfaState(r.user.id, AMR.password);
      const next = mfa.required ? `/login/stepup?return_to=${encodeURIComponent(returnTo)}` : returnTo;
      return wantsJson ? { redirect: next } : reply.redirect(next, 303);
    });

    // ---- step-up page: confirm a second factor, or enroll a first one. Which options show depends on the user's factors,
    // the session's level and what /authorize asked for (level=phr: a passkey only).
    app.get("/login/stepup", { schema: { hide: true, querystring: stepupQuery } }, async (req, reply) => {
      const returnTo = req.query.return_to ?? "/";
      const s = await auth.resolve(req.cookies[SID_COOKIE]);
      if (!s) return reply.redirect(`/login?return_to=${encodeURIComponent(req.url)}`, 303);
      const options = stepupChoices(await mfaState(s.userId, s.amr), s.amr, req.query.level === "phr");
      const { email } = await users.mustGet(s.userId);
      const account = { email, switchUrl: `/login?return_to=${encodeURIComponent(withoutPickedOrg(returnTo))}` };
      return reply.view("stepup.eta", { csrf: await reply.generateCsrf(), returnTo, account, ...options });
    });

    const toStepup = (url: string) => `/login/stepup?return_to=${encodeURIComponent(url)}`;

    // ---- add a way to sign in. Here and not in the console: a passkey belongs to this address, and a new factor changes
    // the cookie of this address. `done` tells the Security page what to say.
    app.get("/login/add/:factor", { schema: { hide: true, params: addFactorParams, querystring: addFactorQuery } }, async (req, reply) => {
      const s = await auth.resolve(req.cookies[SID_COOKIE]);
      if (!s) return reply.redirect(`/login?return_to=${encodeURIComponent(req.url)}`, 303);
      const m = await mfaState(s.userId, s.amr);
      if ((m.required && !m.satisfied) || !canManageFactors(s.amr, m)) return reply.redirect(toStepup(req.url), 303);
      const page = addFactorPage(req.params.factor, req.query.return_to, m);
      if (!page) return reply.redirect(req.query.return_to, 303);
      return reply.view("add-factor.eta", { csrf: await reply.generateCsrf(), ...page });
    });

    // ---- the console on its own address: it has no cookie of this one, so it gets a one-time code for this session
    const often = { rateLimit: { max: env.RATE_LIMIT_MAX * 6, timeWindow: "1 minute" } };
    app.get("/login/console", { schema: { hide: true, querystring: consoleQuery }, config: often }, async (req, reply) => {
      const to = new URL(`${sites.console}${sites.consoleBase.slice(0, -1)}${req.query.to}`);
      if (!sites.split) return reply.redirect(to.href, 303);
      const s = await auth.resolve(req.cookies[SID_COOKIE]);
      if (!s) {
        const why = req.query.reason ? `&reason=${req.query.reason}` : "";
        return reply.redirect(`/login?return_to=${encodeURIComponent(req.url)}${why}`, 303);
      }
      const m = await mfaState(s.userId, s.amr);
      if (m.required && !m.satisfied) return reply.redirect(toStepup(req.url), 303);
      to.hash = `signin=${await auth.grantConsole(s.sid, req.query.challenge)}`; // a fragment: it never reaches a server log
      return reply.header("cache-control", "no-store").redirect(to.href, 303);
    });
    app.post(
      "/admin/session/exchange",
      {
        schema: op(
          {
            tag: "Session",
            summary: "Open the console session",
            description:
              "For the console on its own address (`CONSOLE_URL`): exchanges the one-time code from `/login/console` for the console's own cookie, `__Host-aegis_console`. It is the same session as on the sign-in address: it has the same level and ends with it. `401` when the code is wrong, used or more than 60 seconds old. JSON only (`415`).",
            who: "The console. Rate limited.",
            auth: "none",
            errors: [401, 404, 429],
          },
          { body: exchangeBody, response: { 200: exchangeDto } },
        ),
        config: often,
        preHandler: jsonOnly,
      },
      async (req, reply) => {
        if (!sites.split) throw notFound("Route");
        const s = await auth.openConsole(req.body.code, req.body.verifier);
        if (!s) throw unauthorized("This sign-in code is wrong, used or expired");
        reply.setCookie(CONSOLE_COOKIE, s.token, { ...cookieOpts(s.expiresAt), sameSite: "strict" });
        return { signedInWith: Date.now() - s.authTime.getTime() < JUST_NOW ? methodOf(s.amr) : null };
      },
    );

    // ---- JSON session for the Management API (console / scripts)
    app.post(
      "/admin/session",
      {
        schema: op(
          {
            tag: "Session",
            summary: "Sign in (email + password)",
            description:
              "Creates a management session. Sets `__Host-aegis_sid` and returns the `csrfToken` to send as `x-csrf-token` on unsafe requests. When `mfa.required` and not `mfa.satisfied` the session is restricted: the user must step up at `/login/stepup` (passkey or authenticator code), or enroll a first factor there when an organization of theirs demands one and they have none; every other route answers `401 mfa_required`. This applies to every user who has enrolled a second factor and to the members of an organization with `requireMfa`.",
            who: "Anyone with valid credentials. Rate limited by address. After 10 wrong passwords for one email there is also a growing wait, up to 5 minutes (`429 login_wait`), except in a browser where the person signed in before. The response is identical for unknown accounts and wrong passwords. JSON only (`415`).",
            audit: "auth.login / auth.login_failed",
            auth: "none",
            errors: [401, 429],
          },
          { body: sessionBody, response: { 200: sessionDto } },
        ),
        config: limit,
        preHandler: jsonOnly,
      },
      async (req, reply) => {
        const r = await auth.loginWithPassword(req.body.email, req.body.password, browserOf(req));
        if (r.error) {
          await recordFailure(req, r);
          if (r.error === "wait") throw tooMany();
          throw unauthorized("Invalid email or password");
        }
        await recordLogin(req, r.user.id);
        signedIn(req, reply, r);
        return {
          userId: r.user.id,
          email: r.user.email,
          name: r.user.name,
          avatarUpdatedAt: r.user.avatarUpdatedAt,
          createdAt: r.user.createdAt,
          emailVerifiedAt: r.user.emailVerifiedAt,
          csrfToken: await reply.generateCsrf(),
          mailEnabled: await mailEnabled(),
          feedbackEnabled: await feedbackEnabled(),
          mfa: await mfaState(r.user.id, AMR.password),
          refusedIp: await refusedIp(r.user.id, req.ip),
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
        return {
          userId: u.id,
          email: u.email,
          name: u.name,
          avatarUpdatedAt: u.avatarUpdatedAt,
          createdAt: u.createdAt,
          emailVerifiedAt: u.emailVerifiedAt,
          csrfToken: await reply.generateCsrf(),
          mailEnabled: await mailEnabled(),
          feedbackEnabled: await feedbackEnabled(),
          mfa: await mfaState(u.id, a.amr),
          refusedIp: await refusedIp(u.id, req.ip),
        };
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
            description:
              "Ends the current session, clears the cookie and tells every application entered with it (back-channel logout). On the console's own address it ends the sign-in session too.",
            who: "Any authenticated user.",
            effects: "The session and its refresh tokens are revoked.",
          },
          { response: { 204: z.null().describe("no content") } },
        ),
      },
      async (req, reply) => {
        await endSession(actorOf(req).sid);
        return reply
          .clearCookie(sites.of(req.headers.host) === "api" ? CONSOLE_COOKIE : SID_COOKIE, { path: "/" })
          .status(204)
          .send(null);
      },
    );
  };
