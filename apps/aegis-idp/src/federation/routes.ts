import type { FastifyReply, FastifyRequest } from "fastify";
import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import { z } from "zod";
import type { AuditService } from "../audit";
import { type AuthService, cookieOpts, type MfaState, type RememberBrowser, SID_COOKIE } from "../auth";
import { AMR } from "../common/acr";
import { actorOf } from "../common/auth";
import { type Brand, clientIdOf } from "../common/brand";
import { conflict, notFound } from "../common/errors";
import type { Guards } from "../common/guards";
import { op } from "../common/openapi";
import { originOf } from "../common/origin";
import { returnTo } from "../common/schemas";
import type { CredentialsService } from "../credentials";
import type { Env } from "../env";
import type { FederationService, Finished } from "./contract";

export const GOOGLE_COOKIE = "__Host-aegis_google";
const startQuery = z.object({ return_to: returnTo.default("/") });
// Google adds more (scope, authuser, hd...): ignored
const callbackQuery = z.object({
  state: z.string().max(200).optional().catch(undefined),
  code: z.string().max(2000).optional().catch(undefined),
  error: z.string().max(200).optional().catch(undefined),
});
const SECURITY = "/console/profile";
const googleDto = z.object({
  enabled: z.boolean().describe("the server has sign-in with Google"),
  connected: z.object({ email: z.string(), createdAt: z.date() }).nullable(),
});
const loginPage = (to: string, google?: string) => `/login?return_to=${encodeURIComponent(to)}${google ? `&google=${google}` : ""}`;

type Deps = {
  federation: FederationService;
  auth: AuthService;
  credentials: CredentialsService;
  audit: AuditService;
  brandOf: (clientId: string | null) => Promise<Brand | null>;
  mfaState: (userId: string, amr: readonly string[]) => Promise<MfaState>;
  passkeys: (userId: string) => Promise<number>;
  remember: RememberBrowser;
};

export const federationRoutes =
  (d: Deps, g: Guards, env: Pick<Env, "RATE_LIMIT_MAX">): FastifyPluginAsyncZod =>
  async (app) => {
    const { federation, auth, audit, remember } = d;
    const limit = { rateLimit: { max: env.RATE_LIMIT_MAX, timeWindow: "1 minute" } };
    const tag = "Account security";

    app.get("/login/google", { schema: { hide: true, querystring: startQuery }, config: limit }, async (req, reply) => {
      const to = req.query.return_to;
      const brand = await d.brandOf(clientIdOf(to));
      // "Confirme que é você": Google signs in without asking for anything, so it proves nothing
      const asked = new URL(to, "http://x").searchParams.has("auth_after");
      if (!federation.enabled || asked || brand?.googleLogin === false) return reply.redirect(loginPage(to), 303);
      const s = await federation.start({ returnTo: to });
      return reply.setCookie(GOOGLE_COOKIE, s.state, cookieOpts(s.expiresAt)).redirect(s.url, 303);
    });

    const record = (requestId: string, action: string, userId: string | undefined, metadata?: Record<string, string>) =>
      audit.record({ action, actorId: userId, ...(userId ? { targetType: "user", targetId: userId } : {}), requestId, metadata });

    const refused = async (req: FastifyRequest, r: Finished & { kind: "refused" }) => {
      if (r.purpose === "link") return `${r.returnTo}?google=${r.reason}`;
      if (r.reason !== "canceled")
        await record(req.id, "auth.login_failed", undefined, { method: "google", reason: r.reason, ...originOf(req) });
      return loginPage(r.returnTo, r.reason);
    };
    const enter = async (req: FastifyRequest, reply: FastifyReply, r: Finished & { kind: "login" }) => {
      await audit.record({ action: "auth.login", actorId: r.userId, requestId: req.id, metadata: { method: "google", ...originOf(req) } });
      const s = await auth.createSession(r.userId, [...AMR.google], req.cookies[SID_COOKIE]);
      reply.setCookie(SID_COOKIE, s.token, cookieOpts(s.expiresAt));
      remember(req, reply, r.userId, r.returnTo);
      const mfa = await d.mfaState(r.userId, AMR.google);
      return reply.redirect(mfa.required ? `/login/stepup?return_to=${encodeURIComponent(r.returnTo)}` : r.returnTo, 303);
    };
    app.get("/login/google/callback", { schema: { hide: true, querystring: callbackQuery }, config: limit }, async (req, reply) => {
      const session = await auth.resolve(req.cookies[SID_COOKIE]);
      const answer = { ...req.query, cookie: req.cookies[GOOGLE_COOKIE], sessionUserId: session?.userId ?? null };
      const r = await federation.finish(answer);
      if (r.kind === "confirm")
        return reply.setCookie(GOOGLE_COOKIE, r.state, cookieOpts(r.expiresAt)).redirect(loginPage(r.returnTo, "confirm"), 303);
      reply.clearCookie(GOOGLE_COOKIE, { path: "/" });
      if (r.kind === "refused") return reply.redirect(await refused(req, r), 303);
      if (r.kind === "linked" || r.linked) await record(req.id, "user.google_link", r.userId);
      if (r.kind === "linked") return reply.redirect(`${r.returnTo}?google=linked`, 303);
      return enter(req, reply, r);
    });

    app.get(
      "/me/google",
      {
        preHandler: g.session,
        schema: op(
          {
            tag,
            summary: "Your Google account",
            description: "Whether a Google account is connected, and which.",
            who: "Any authenticated user.",
          },
          { response: { 200: googleDto } },
        ),
      },
      async (req) => ({ enabled: federation.enabled, connected: await federation.of(actorOf(req).userId) }),
    );
    app.post(
      "/me/google",
      {
        preHandler: g.factors,
        config: limit,
        schema: op(
          {
            tag,
            summary: "Connect a Google account",
            description: "Answers the address to open in the browser. Google sends the person back to the Security page.",
            who: "Any authenticated user. Once the user has a second factor, the session must have proven the strongest one (`401 mfa_required` otherwise).",
            audit: "user.google_link",
            errors: [404, 409],
          },
          { response: { 200: z.object({ redirect: z.string() }) } },
        ),
      },
      async (req, reply) => {
        const { userId } = actorOf(req);
        if (!federation.enabled) throw notFound("Google sign-in");
        if (await federation.of(userId)) throw conflict("A Google account is already connected; disconnect it first");
        const s = await federation.start({ returnTo: SECURITY, linkUserId: userId });
        reply.setCookie(GOOGLE_COOKIE, s.state, cookieOpts(s.expiresAt));
        return { redirect: s.url };
      },
    );
    app.delete(
      "/me/google",
      {
        preHandler: g.factors,
        schema: op(
          {
            tag,
            summary: "Disconnect your Google account",
            description:
              "Sign-in with Google stops working for this account. `409` when it is the only way in (no password and no passkey).",
            who: "Any authenticated user, with the strongest factor they have.",
            audit: "user.google_unlink",
            errors: [404, 409],
          },
          { response: { 204: z.null().describe("no content") } },
        ),
      },
      async (req, reply) => {
        const { userId } = actorOf(req);
        if (!(await federation.of(userId))) throw notFound("Google account");
        const [password, passkeys] = await Promise.all([d.credentials.hasPassword(userId), d.passkeys(userId)]);
        if (!password && !passkeys) throw conflict("Google is the only way into this account; create a password first");
        await federation.unlink(userId);
        await audit.recordFrom(req, { action: "user.google_unlink", targetType: "user", targetId: userId });
        return reply.status(204).send(null);
      },
    );
  };
