import { z } from "zod";
import { ex } from "../common/openapi";
import { segment, uuid } from "../common/schemas";

const role = z.enum(["OWNER", "ADMIN", "MEMBER"]);
const status = z.enum(["ACTIVE", "SUSPENDED"]);
export const orgDto = z.object({
  id: uuid,
  slug: z.string(),
  name: z.string(),
  status,
  requireMfa: z.boolean(),
  createdAt: z.date(),
  iconUpdatedAt: z.date().nullable().describe("when the icon last changed, null = none; the icon is at /orgs/{id}/icon?v=<epoch ms>"),
});
export const createOrgBody = ex(z.object({ slug: segment, name: z.string().min(1).max(120) }), { slug: "acme", name: "Acme Ltda" });
export const updateOrgBody = ex(
  z.object({
    name: z.string().min(1).max(120).optional(),
    requireMfa: z.boolean().optional().describe("require a passkey for every member signing in to any app as this org"),
  }),
  { name: "Acme", requireMfa: true },
);
export const memberDto = z.object({
  id: uuid,
  orgId: uuid,
  userId: uuid,
  email: z.string(),
  name: z.string(),
  avatarUpdatedAt: z.date().nullable().describe("the user's picture: /users/{userId}/avatar?v=<epoch ms>, null = none"),
  orgRole: role,
  status,
  customAccess: z.boolean().optional().describe("has direct permission grants in some app (exceptions to the roles)"),
  groupIds: z.array(uuid).optional().describe("the access groups the person is in (only in the list)"),
});
export const memberParams = z.object({ id: uuid, memberId: uuid });
export const changeRoleBody = ex(z.object({ orgRole: role }), { orgRole: "ADMIN" });
export const entitlementParams = z.object({ id: uuid, appId: uuid });
