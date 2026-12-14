import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import { z } from "zod";
import type { AuditService } from "../audit";
import type { Guards } from "../common/guards";
import { op } from "../common/openapi";
import { idParam } from "../common/schemas";
import type { ApplicationsService } from "./contract";
import { appDto, createAppBody, secretResponse, updateAppBody } from "./schemas";
import { toDto } from "./service";

const who = "Platform OWNER or ADMIN only.";

export const applicationsRoutes =
  (apps: ApplicationsService, audit: AuditService, g: Guards): FastifyPluginAsyncZod =>
  async (app) => {
    const tag = "Applications";
    app.post(
      "/admin/apps",
      {
        preHandler: g.staff,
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
          metadata: { slug: a.slug },
        });
        return reply.status(201).send({ ...toDto(a), clientSecret });
      },
    );
    app.get(
      "/admin/apps",
      {
        preHandler: g.staff,
        schema: op(
          {
            tag,
            summary: "List applications",
            description: "Lists all registered applications (client secrets are never returned).",
            who,
          },
          { response: { 200: z.array(appDto) } },
        ),
      },
      async () => (await apps.list()).map(toDto),
    );
    app.get(
      "/admin/apps/:id",
      {
        preHandler: g.staff,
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
        preHandler: g.staff,
        schema: op(
          {
            tag,
            summary: "Update an application",
            description:
              "Changes `name`, `redirectUris`, `postLogoutRedirectUris` or `requireMfa`. The `slug` cannot change: sending it is a validation error (`400`) and the database also refuses it.",
            who,
            effects:
              "Takes effect for new authorizations immediately. `requireMfa=true` makes every sign-in to this application require a passkey.",
            audit: "application.update",
            errors: [404],
          },
          { params: idParam, body: updateAppBody, response: { 200: appDto } },
        ),
      },
      async (req) => {
        const a = await apps.update(req.params.id, req.body);
        await audit.recordFrom(req, { action: "application.update", targetType: "application", targetId: a.id });
        return toDto(a);
      },
    );
    app.post(
      "/admin/apps/:id/rotate-secret",
      {
        preHandler: g.staff,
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
