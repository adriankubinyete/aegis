import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import { z } from "zod";
import type { AuditService } from "../audit";
import { notFound, unprocessable } from "../common/errors";
import type { Guards } from "../common/guards";
import { sendImage } from "../common/images";
import { op } from "../common/openapi";
import { pageOf, pageQuery, sortQuery } from "../common/paging";
import { idParam, uuid } from "../common/schemas";
import { checkTarget } from "../webhooks";
import type { ApplicationsService } from "./contract";
import { appDto, createAppBody, iconBody, secretResponse, updateAppBody } from "./schemas";
import { toDto } from "./service";

const who = "catalog:manage (reading: catalog:read).";

export const applicationsRoutes =
  (
    apps: ApplicationsService,
    audit: AuditService,
    g: Guards,
    revokeApp: (applicationId: string) => Promise<void>,
    production: boolean,
  ): FastifyPluginAsyncZod =>
  async (app) => {
    const tag = "Applications";
    app.post(
      "/admin/apps",
      {
        preHandler: g.can("catalog:manage"),
        schema: op(
          {
            tag,
            summary: "Register an application",
            description:
              "Registers an OIDC client. `slug` is permanent and becomes the first segment of every permission key (`<slug>:<resource>:<action>`). Confidential clients receive a `clientSecret`, shown exactly once. Redirect URIs are matched exactly.",
            who,
            effects: "Creates the application; no organization is entitled to it yet.",
            audit: "application.create",
            errors: [409],
          },
          { body: createAppBody, response: { 201: secretResponse } },
        ),
      },
      async (req, reply) => {
        const { app: a, clientSecret } = await apps.create(req.body);
        await audit.recordFrom(req, {
          action: "application.create",
          targetType: "application",
          targetId: a.id,
          metadata: { slug: a.slug, kind: a.kind },
        });
        return reply.status(201).send({ ...toDto(a), clientSecret });
      },
    );
    app.get(
      "/admin/apps",
      {
        preHandler: g.can("catalog:read"),
        schema: op(
          {
            tag,
            summary: "List applications",
            description:
              "Lists all registered applications (client secrets are never returned). With `orgId`, only the ones entitled to that organization. By slug, keyset paged (`limit`, `cursor`); `q` searches slug, name and client id.",
            who,
          },
          {
            querystring: pageQuery.extend({
              ...sortQuery(["slug", "name", "createdAt"] as const, "slug", "asc").shape,
              orgId: uuid.optional(),
              status: z.enum(["ACTIVE", "SUSPENDED"]).optional(),
            }),
            response: { 200: pageOf(appDto) },
          },
        ),
      },
      async (req) => {
        const p = await apps.list(req.query);
        return { ...p, items: p.items.map(toDto) };
      },
    );
    app.get(
      "/admin/apps/:id",
      {
        preHandler: g.can("catalog:read"),
        schema: op(
          {
            tag,
            summary: "Get an application",
            description: "Returns one application.",
            who,
            errors: [404],
          },
          { params: idParam, response: { 200: appDto } },
        ),
      },
      async (req) => toDto(await apps.mustGet(req.params.id)),
    );
    app.patch(
      "/admin/apps/:id",
      {
        preHandler: g.can("catalog:manage"),
        schema: op(
          {
            tag,
            summary: "Update an application",
            description:
              "Changes `name`, `kind`, `redirectUris`, `postLogoutRedirectUris`, `backchannelLogoutUri` or `requireMfa`. The `slug` cannot change: sending it is a validation error (`400`) and the database also refuses it.",
            who,
            effects:
              "Takes effect for new authorizations immediately. `requireMfa=true` makes every sign-in to this application require a passkey. `kind=INTEGRATED` takes roles and permissions out of its tokens and keeps them stored; `kind=CONTROLLED` brings them back, and where every member could enter, each one keeps the access as their own.",
            audit: "application.update",
            errors: [404, 422],
          },
          { params: idParam, body: updateAppBody, response: { 200: appDto } },
        ),
      },
      async (req) => {
        const refused = req.body.backchannelLogoutUri && (await checkTarget(req.body.backchannelLogoutUri, production));
        if (refused) throw unprocessable(refused);
        const a = await apps.update(req.params.id, req.body);
        await audit.recordFrom(req, {
          action: "application.update",
          targetType: "application",
          targetId: a.id,
          metadata: {
            ...(req.body.provisioning === undefined ? {} : { provisioning: a.provisioning }),
            ...(req.body.kind === undefined ? {} : { kind: a.kind }),
          },
        });
        return toDto(a);
      },
    );
    app.put(
      "/admin/apps/:id/icon",
      {
        preHandler: g.can("catalog:manage"),
        schema: op(
          {
            tag,
            summary: "Set the application icon",
            description:
              "Stores the icon shown on the sign-in page and in the console. PNG, JPEG or WebP, at most 256 KiB; the type is read from the bytes. SVG is refused (it can carry script).",
            who,
            effects: "The icon is served publicly at `iconUrl`; a new icon gets a new URL.",
            audit: "application.icon_update",
            errors: [400, 404],
          },
          { params: idParam, body: iconBody, response: { 200: appDto } },
        ),
      },
      async (req) => {
        const a = await apps.setIcon(req.params.id, Buffer.from(req.body.image, "base64"));
        await audit.recordFrom(req, { action: "application.icon_update", targetType: "application", targetId: a.id });
        return toDto(a);
      },
    );
    app.delete(
      "/admin/apps/:id/icon",
      {
        preHandler: g.can("catalog:manage"),
        schema: op(
          {
            tag,
            summary: "Remove the application icon",
            description: "Removes the icon.",
            who,
            audit: "application.icon_remove",
            errors: [404],
          },
          { params: idParam, response: { 200: appDto } },
        ),
      },
      async (req) => {
        const a = await apps.removeIcon(req.params.id);
        await audit.recordFrom(req, { action: "application.icon_remove", targetType: "application", targetId: a.id });
        return toDto(a);
      },
    );
    app.get(
      "/apps/:clientId/icon",
      {
        schema: op(
          {
            tag,
            summary: "Get an application icon",
            description: "Public: the sign-in page shows it. The `v` query (from `iconUrl`) only busts caches.",
            who: "Anyone.",
            errors: [404],
          },
          { params: z.object({ clientId: z.string().max(64) }), querystring: z.object({ v: z.string().max(20).optional() }) },
        ),
      },
      async (req, reply) => {
        const icon = await apps.iconByClientId(req.params.clientId);
        if (!icon) throw notFound("Icon");
        return sendImage(reply, icon, !!req.query.v, "public");
      },
    );
    for (const [path, status] of [
      ["suspend", "SUSPENDED"],
      ["unsuspend", "ACTIVE"],
    ] as const) {
      app.post(
        `/admin/apps/:id/${path}`,
        {
          preHandler: g.can("catalog:manage"),
          schema: op(
            {
              tag,
              summary: status === "SUSPENDED" ? "Suspend an application" : "Reactivate an application",
              description:
                status === "SUSPENDED"
                  ? "For a client thought compromised: sign-ins (`/authorize`) and token calls (`/token`) are refused at once and its refresh tokens are revoked. Access tokens already issued die by TTL. Not the aegis system app (`409`)."
                  : "Sign-ins and token calls work again. Revoked refresh tokens stay revoked: people sign in again.",
              who,
              audit: `application.${path}`,
              errors: [404, 409],
            },
            { params: idParam, response: { 200: appDto } },
          ),
        },
        async (req) => {
          const a = await apps.setStatus(req.params.id, status);
          if (status === "SUSPENDED") await revokeApp(a.id);
          await audit.recordFrom(req, {
            action: `application.${path}`,
            targetType: "application",
            targetId: a.id,
            metadata: { slug: a.slug },
          });
          return toDto(a);
        },
      );
    }
    app.delete(
      "/admin/apps/:id",
      {
        preHandler: g.can("catalog:manage"),
        schema: op(
          {
            tag,
            summary: "Delete an application",
            description:
              "Deletes the app with its roles, permissions and icon, and takes it from every organization that had it (their members lose the access and the roles in it). Refused (`409`) for the aegis system app.",
            who,
            effects: "Sign-ins to it stop at once; issued access tokens die by TTL.",
            audit: "application.delete",
            errors: [404, 409],
          },
          { params: idParam, response: { 200: z.object({ ok: z.literal(true) }) } },
        ),
      },
      async (req) => {
        const a = await apps.remove(req.params.id);
        await audit.recordFrom(req, {
          action: "application.delete",
          targetType: "application",
          targetId: a.id,
          metadata: { slug: a.slug, orgs: a.orgs },
        });
        return { ok: true as const };
      },
    );
    app.post(
      "/admin/apps/:id/rotate-secret",
      {
        preHandler: g.can("catalog:manage"),
        schema: op(
          {
            tag,
            summary: "Rotate the client secret",
            description: "Issues a new client secret (shown once) and invalidates the old one immediately. Only for confidential clients.",
            who,
            effects: "The previous secret stops working at once; existing tokens stay valid.",
            audit: "application.rotate_secret",
            errors: [404, 409],
          },
          { params: idParam, response: { 200: secretResponse } },
        ),
      },
      async (req) => {
        const { app: a, clientSecret } = await apps.rotateSecret(req.params.id);
        await audit.recordFrom(req, { action: "application.rotate_secret", targetType: "application", targetId: a.id });
        return { ...toDto(a), clientSecret };
      },
    );
  };
