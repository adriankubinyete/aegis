import { z } from "zod";
import { ex } from "../common/openapi";
import { resourcePath, segment, uuid } from "../common/schemas";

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
export const createPermissionBody = ex(
  z.object({ resource: resourcePath.describe("dots for sub-resources: panel.alerts"), action: segment }),
  { resource: "panel.alerts", action: "configure" },
);
export const matrixBody = ex(
  z.object({
    roles: z
      .array(
        z.object({ roleId: uuid, permissionIds: z.array(uuid).max(500).describe("the complete permission set this role should hold") }),
      )
      .min(1)
      .max(100),
  }),
  { roles: [{ roleId: "0b6f1c8e-6c36-4f43-9f5c-3d2a6f1a7b10", permissionIds: ["7d9e2a41-3b5c-4f1e-9a8d-2c6b4e0f1a23"] }] },
);
export const matrixResult = z.object({
  changes: z.array(z.object({ roleId: uuid, added: z.array(uuid), removed: z.array(uuid) })).describe("only the roles that changed"),
});
export const rolePermParams = z.object({ id: uuid, permissionId: uuid });
export const accessParams = z.object({ id: uuid, memberId: uuid, appId: uuid });
export const setAccessBody = ex(
  z.object({ roleIds: z.array(uuid).max(100).describe("the complete set of this app's roles the member should hold") }),
  { roleIds: ["0b6f1c8e-6c36-4f43-9f5c-3d2a6f1a7b10"] },
);
export const accessDto = z.object({
  applicationId: uuid,
  direct: z.boolean().describe("given to this person, outside the groups; false: only the groups open it"),
  roleIds: z.array(uuid).describe("the roles given to this person"),
  permissionIds: z.array(uuid).describe("direct grants to this member, on top of the roles"),
  groups: z
    .array(z.object({ id: uuid, name: z.string(), roleIds: z.array(uuid) }))
    .describe("the access groups of the organization that open it for this person; everything is summed"),
  everyone: z.boolean().describe("every member of the organization enters this application"),
  suspendedByApp: z.boolean().describe("the application itself stopped this person (through /v1): no sign-in to it, whatever the roles"),
});
export const setGrantsBody = ex(
  z.object({ permissionIds: z.array(uuid).max(500).describe("the complete set of direct grants the member should hold in this app") }),
  { permissionIds: ["7d9e2a41-3b5c-4f1e-9a8d-2c6b4e0f1a23"] },
);
export const grantsResult = z.object({ added: z.array(z.string()), removed: z.array(z.string()), now: z.array(z.string()) });
