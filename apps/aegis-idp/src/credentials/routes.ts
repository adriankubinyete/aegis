import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import type { AuditService } from "../audit";
import type { Brand } from "../common/brand";
import { AppError } from "../common/errors";
import type { Guards } from "../common/guards";
import { type Mailer, mailOn } from "../common/mailer";
import { op } from "../common/openapi";
import { okSchema } from "../common/schemas";
import type { Env } from "../env";
import type { CredentialsService } from "./contract";
import { deliverPasswordLink } from "./mail";
import { forgotBody, forgotQuery, previewLinkBody, previewLinkResponse, redeemBody } from "./schemas";

/** The pages and endpoints behind "forgot my password" and the links that set a password. Public: the link is the credential. */
export const credentialsRoutes =
  (
    credentials: CredentialsService,
    audit: AuditService,
    g: Guards,
    env: Pick<Env, "RATE_LIMIT_MAX" | "ISSUER">,
    mailer: Mailer | null,
    /** ends every browser session and refresh family of the person */
    signOutEverywhere: (userId: string) => Promise<void>,
    /** forgets the factors enrolled before the person proved the address: someone else may have made the account */
    onFirstProof: (userId: string) => Promise<void>,
    brandOf: (clientId: string | null | undefined) => Promise<Brand | null>,
  ): FastifyPluginAsyncZod =>
  async (app) => {
    const limited = { rateLimit: { max: env.RATE_LIMIT_MAX, timeWindow: "1 minute" } };
    const tag = "Recovery";

    app.get("/forgot", { schema: { hide: true, querystring: forgotQuery } }, async (req, reply) =>
      reply.view("forgot.eta", { csrf: await reply.generateCsrf(), mail: await mailOn(mailer), returnTo: req.query.return_to ?? null }),
    );
    // the token stays in the URL fragment (never reaches servers or proxy logs): static/password.js reads it
    app.get("/password", { schema: { hide: true } }, async (_req, reply) =>
      reply.view("password.eta", { csrf: await reply.generateCsrf() }),
    );

    app.post(
      "/password/forgot",
      {
        preHandler: g.csrf,
        config: limited,
        schema: op(
          {
            tag,
            summary: "Ask for a password link",
            description:
              "Emails a link (1 hour, single use) if an active account has this email. The answer is the same for any email. At most one mail per person every 5 minutes.",
            who: "Public. Rate limited.",
            audit: "auth.password_forgot",
            auth: "none",
            errors: [409, 429],
          },
          { body: forgotBody, response: { 200: okSchema } },
        ),
      },
      async (req) => {
        if (!(await mailOn(mailer))) throw new AppError(409, "mail_unavailable", "Email is not set up");
        // not awaited: neither the answer nor its timing says whether the account exists
        void (async () => {
          const l = await credentials.createSelfLink(req.body.email);
          if ("skipped" in l) return req.log.info({ ns: "mail", reason: l.skipped, userId: l.userId }, "password link not sent");
          const { emailed } = await deliverPasswordLink(
            { credentials, mailer, log: req.log, issuer: env.ISSUER },
            l.email,
            l,
            "email",
            true,
            await brandOf(req.body.app),
          );
          await audit.record({
            action: "auth.password_forgot",
            targetType: "user",
            targetId: l.userId,
            requestId: req.id,
            metadata: { kind: l.kind, emailed },
          });
        })().catch((e) => req.log.warn({ ns: "mail", err: (e as Error).message }, "password link failed"));
        return { ok: true as const };
      },
    );
    app.post(
      "/password/preview",
      {
        config: limited,
        schema: op(
          {
            tag,
            summary: "Look at a password link",
            description: "Whose it is, and whether it activates the account or resets its password. Used by the /password page.",
            who: "Public; the token is the credential.",
            auth: "none",
            errors: [410, 429],
          },
          { body: previewLinkBody, response: { 200: previewLinkResponse } },
        ),
      },
      (req) => credentials.previewLink(req.body.token),
    );
    app.post(
      "/password/redeem",
      {
        config: limited,
        schema: op(
          {
            tag,
            summary: "Set the password with a link",
            description:
              "Single use; the person's other links stop working. Does not sign in, and a second factor is still asked at the next sign-in.",
            who: "Public; the token is the credential.",
            effects:
              "Revokes every browser session and refresh-token family of the person. An emailed link also verifies the email; the first time, it removes the second factors and the Google account connected before (never for people with access to Aegis).",
            audit: "user.activate / user.password_reset",
            auth: "none",
            errors: [410, 429],
          },
          { body: redeemBody, response: { 200: okSchema } },
        ),
      },
      async (req) => {
        const r = await credentials.redeemLink(req.body.token, req.body.password, onFirstProof);
        await signOutEverywhere(r.userId);
        await audit.record({
          action: r.kind === "activate" ? "user.activate" : "user.password_reset",
          actorId: r.userId,
          targetType: "user",
          targetId: r.userId,
          requestId: req.id,
        });
        return { ok: true as const };
      },
    );
  };
