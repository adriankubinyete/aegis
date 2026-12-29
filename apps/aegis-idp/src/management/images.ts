// Organization icons and user pictures: upload, remove and read (the bytes never go through the cached rows).
import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import { z } from "zod";
import type { AuditService } from "../audit";
import { actorOf } from "../common/auth";
import { notFound } from "../common/errors";
import type { Guards } from "../common/guards";
import { decodeImage, imageBody, sendImage } from "../common/images";
import { op } from "../common/openapi";
import { idParam, uuid } from "../common/schemas";
import type { OrganizationsService } from "../organizations";
import { orgDto } from "../organizations";
import type { UsersService } from "../users";
import { userDto } from "../users";

type App = Parameters<FastifyPluginAsyncZod>[0];
export type ImageDeps = { users: UsersService; orgs: OrganizationsService; audit: AuditService };
const versionQuery = z.object({ v: z.string().max(20).optional().describe("only busts caches") });
const image = "PNG, JPEG or WebP, at most 256 KiB; the type is read from the bytes. SVG is refused (it can carry script).";

export function imageRoutes(app: App, d: ImageDeps, g: Guards) {
  orgIcon(app, d, g);
  ownAvatar(app, d, g);
  staffAvatar(app, d, g);
  app.get(
    "/users/:id/avatar",
    {
      preHandler: g.session,
      schema: op(
        {
          tag: "Users",
          summary: "Get a user's picture",
          description: "Any signed-in person (the console lists members with it).",
          who: "Signed in.",
          errors: [404],
        },
        { params: idParam, querystring: versionQuery },
      ),
    },
    async (req, reply) => {
      const img = await d.users.avatar({ userId: req.params.id });
      if (!img) throw notFound("Picture");
      return sendImage(reply, img, !!req.query.v, "private");
    },
  );
  app.get(
    "/pictures/:key",
    {
      schema: op(
        {
          tag: "Users",
          summary: "Get a person's picture by its public address",
          description:
            "The `picture` that applications receive. The address is random, and it stops working when the person changes or removes the picture (caches keep it for up to 5 minutes).",
          who: "Anyone with the address.",
          errors: [404],
        },
        { params: z.object({ key: uuid }) },
      ),
    },
    async (req, reply) => {
      const img = await d.users.avatar({ key: req.params.key });
      if (!img) throw notFound("Picture");
      reply.header("cross-origin-resource-policy", "cross-origin"); // the applications show it on their own pages
      return sendImage(reply, img, false, "public");
    },
  );
}

function orgIcon(app: App, { orgs, audit }: ImageDeps, g: Guards) {
  const who = "orgs:update there (the same rule as updating the org).";
  app.put(
    "/admin/orgs/:id/icon",
    {
      preHandler: g.session,
      schema: op(
        {
          tag: "Organizations",
          summary: "Set the organization icon",
          description: image,
          who,
          audit: "org.icon_update",
          errors: [400, 403, 404],
        },
        { params: idParam, body: imageBody, response: { 200: orgDto } },
      ),
    },
    async (req) => {
      const o = await orgs.setIcon(actorOf(req).userId, req.params.id, decodeImage(req.body.image));
      await audit.recordFrom(req, { action: "org.icon_update", orgId: o.id, targetType: "organization", targetId: o.id });
      return o;
    },
  );
  app.delete(
    "/admin/orgs/:id/icon",
    {
      preHandler: g.session,
      schema: op(
        {
          tag: "Organizations",
          summary: "Remove the organization icon",
          description: "Removes the icon.",
          who,
          audit: "org.icon_remove",
          errors: [403, 404],
        },
        { params: idParam, response: { 200: orgDto } },
      ),
    },
    async (req) => {
      const o = await orgs.removeIcon(actorOf(req).userId, req.params.id);
      await audit.recordFrom(req, { action: "org.icon_remove", orgId: o.id, targetType: "organization", targetId: o.id });
      return o;
    },
  );
  app.get(
    "/orgs/:id/icon",
    {
      preHandler: g.session,
      schema: op(
        {
          tag: "Organizations",
          summary: "Get an organization icon",
          description: "Who sees every organization in Aegis, or a member of the org.",
          who: "Signed in, with read access to the org.",
          errors: [403, 404],
        },
        { params: idParam, querystring: versionQuery },
      ),
    },
    async (req, reply) => {
      await orgs.assertCanRead(actorOf(req).userId, req.params.id);
      const img = await orgs.icon(req.params.id);
      if (!img) throw notFound("Icon");
      return sendImage(reply, img, !!req.query.v, "private");
    },
  );
}

function ownAvatar(app: App, { users, audit }: ImageDeps, g: Guards) {
  app.put(
    "/me/avatar",
    {
      preHandler: g.session,
      schema: op(
        {
          tag: "Users",
          summary: "Set my picture",
          description: image,
          who: "Signed in (yourself).",
          audit: "user.avatar_update",
          errors: [400],
        },
        { body: imageBody, response: { 200: userDto } },
      ),
    },
    async (req) => {
      const u = await users.setAvatar(actorOf(req).userId, decodeImage(req.body.image));
      await audit.recordFrom(req, { action: "user.avatar_update", targetType: "user", targetId: u.id });
      return u;
    },
  );
  app.delete(
    "/me/avatar",
    {
      preHandler: g.session,
      schema: op(
        {
          tag: "Users",
          summary: "Remove my picture",
          description: "Removes your picture.",
          who: "Signed in (yourself).",
          audit: "user.avatar_remove",
        },
        { response: { 200: userDto } },
      ),
    },
    async (req) => {
      const u = await users.removeAvatar(actorOf(req).userId);
      await audit.recordFrom(req, { action: "user.avatar_remove", targetType: "user", targetId: u.id });
      return u;
    },
  );
}

function staffAvatar(app: App, { users, audit }: ImageDeps, g: Guards) {
  const who = "users.avatar:manage.";
  app.put(
    "/admin/users/:id/avatar",
    {
      preHandler: g.can("users.avatar:manage"),
      schema: op(
        { tag: "Users", summary: "Set a user's picture", description: image, who, audit: "user.avatar_update", errors: [400, 404] },
        { params: idParam, body: imageBody, response: { 200: userDto } },
      ),
    },
    async (req) => {
      await users.mustGet(req.params.id);
      const u = await users.setAvatar(req.params.id, decodeImage(req.body.image));
      await audit.recordFrom(req, { action: "user.avatar_update", targetType: "user", targetId: u.id });
      return u;
    },
  );
  app.delete(
    "/admin/users/:id/avatar",
    {
      preHandler: g.can("users.avatar:manage"),
      schema: op(
        {
          tag: "Users",
          summary: "Remove a user's picture",
          description: "Removes the picture.",
          who,
          audit: "user.avatar_remove",
          errors: [404],
        },
        { params: idParam, response: { 200: userDto } },
      ),
    },
    async (req) => {
      await users.mustGet(req.params.id);
      const u = await users.removeAvatar(req.params.id);
      await audit.recordFrom(req, { action: "user.avatar_remove", targetType: "user", targetId: u.id });
      return u;
    },
  );
}
