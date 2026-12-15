export { AEGIS_SLUG, ALL_PERMISSIONS, aegisKey, SYSTEM_ROLES } from "./aegis-catalog";
export { defaultPerms } from "./aegis-defaults";
export type {
  AegisPermissionsService,
  AppClaims,
  AuthorizationService,
  PermissionWithKey,
  PolicyService,
  RoleWithPermissions,
} from "./contract";
export type { Decision, OrgRole, PolicyActor } from "./policy";
export { authorizationRoutes as authorizationPlugin } from "./routes";
