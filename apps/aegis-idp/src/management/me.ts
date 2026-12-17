// The signed-in person's own profile: their name, and where they belong.
import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import { z } from "zod";
import type { AuditService } from "../audit";
import type { AuthorizationService } from "../authorization";
import { actorOf } from "../common/auth";
import type { Guards } from "../common/guards";
import { op } from "../common/openapi";
import { uuid } from "../common/schemas";
import type { OrganizationsService } from "../organizations";
import { type UsersService, userDto } from "../users";

type App = Parameters<FastifyPluginAsyncZod>[0];
type Deps = { users: UsersService; orgs: OrganizationsService; authz: AuthorizationService; audit: AuditService };

const myOrg = z.object({
  id: uuid,
  name: z.string(),
  iconUpdatedAt: z.date().nullable(),
  platform: z.boolean().describe("the organization of the Aegis staff"),
  orgRole: z.enum(["OWNER", "ADMIN", "MEMBER"]),
  since: z.date(),
  active: z.boolean().describe("false: the membership or the organization is suspended; nothing opens through it"),
  apps: z.array(
    z.object({
      id: uuid,
      name: z.string(),
      iconUrl: z.string().nullable(),
      roles: z.array(z.string()).describe("your roles in this application, by name"),
      open: z.boolean().describe("false: you cannot sign in to it through this organization now"),
    }),
  ),
});

export function meRoutes(app: App, { users, orgs, authz, audit }: Deps, g: Guards) {
  app.patch(
    "/me",
    {
      preHandler: g.session,
      schema: op(
        {
          tag: "Users",
          summary: "Change my name",
          description: "The name people and applications see. Applications get the new one at the next sign-in or token refresh.",
          who: "Signed in (yourself).",
          audit: "user.update (the name before and after)",
          errors: [400],
        },
        { body: z.object({ name: z.string().trim().min(1).max(120) }), response: { 200: userDto } },
      ),
    },
    async (req) => {
      const { userId } = actorOf(req);
      const was = (await users.mustGet(userId)).name;
      const u = await users.rename(userId, req.body.name);
      await audit.recordFrom(req, { action: "user.update", targetType: "user", targetId: u.id, metadata: { from: was, to: u.name } });
      return u;
    },
  );
  app.get(
    "/me/orgs",
    {
      preHandler: g.session,
      schema: op(
        {
          tag: "Users",
          summary: "My organizations",
          description: "Every organization you belong to, by name, with your role and the applications you can use in it.",
          who: "Signed in (yourself).",
        },
        { response: { 200: z.array(myOrg) } },
      ),
    },
    async (req) => {
      const ms = await orgs.membershipsOf(actorOf(req).userId);
      const apps = Map.groupBy(await authz.appsOf(ms.map((m) => m.memberId)), (a) => a.memberId);
      return ms
        .map((m) => {
          const active = m.status === "ACTIVE" && m.orgStatus === "ACTIVE";
          return {
            id: m.orgId,
            name: m.orgName,
            iconUpdatedAt: m.orgIconUpdatedAt,
            platform: m.platform,
            orgRole: m.orgRole,
            since: m.since,
            active,
            apps: (apps.get(m.memberId) ?? []).map(({ memberId: _, ...a }) => ({ ...a, open: a.open && active })),
          };
        })
        .sort((a, b) => a.name.localeCompare(b.name, "pt-BR", { numeric: true }));
    },
  );
}
