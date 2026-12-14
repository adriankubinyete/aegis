import { z } from "zod";
import { ex } from "../common/openapi";
import { segment, uuid } from "../common/schemas";

export const roleDto = z.object({
  id: uuid,
  applicationId: uuid,
  name: z.string(),
  delegable: z.boolean(),
  permissionIds: z.array(uuid),
});
export const createRoleBody = ex(
  z.object({ name: segment, delegable: z.boolean().default(false).describe("org ADMINs may assign delegable roles") }),
  { name: "editor", delegable: true },
);
export const updateRoleBody = z.object({ name: segment.optional(), delegable: z.boolean().optional() });
export const permissionDto = z.object({
  id: uuid,
  applicationId: uuid,
  resource: z.string(),
  action: z.string(),
  key: z.string().describe("<app-slug>:<resource>:<action>"),
});
// action is free-form per spec, but still segment-shaped so the key stays parseable
export const createPermissionBody = ex(z.object({ resource: segment, action: segment }), { resource: "users", action: "write" });
export const rolePermParams = z.object({ id: uuid, permissionId: uuid });
export const accessParams = z.object({ id: uuid, memberId: uuid, appId: uuid });
export const setAccessBody = ex(
  z.object({ roleIds: z.array(uuid).max(100).describe("the complete set of this app's roles the member should hold") }),
  { roleIds: ["0b6f1c8e-6c36-4f43-9f5c-3d2a6f1a7b10"] },
);
export const accessDto = z.object({ applicationId: uuid, roleIds: z.array(uuid) });
