export { ALL_PERMISSIONS } from "./aegis-catalog";
export { aegisRoutes as aegisPlugin } from "./aegis-routes";
export type {
  AegisPermissionsService,
  AppClaims,
  AuthorizationService,
  OrgGroupsService,
  PermissionWithKey,
  PolicyService,
  RoleWithPermissions,
} from "./contract";
export { orgGroupsRoutes as orgGroupsPlugin } from "./org-groups-routes";
export type { Decision, OrgRole, PolicyActor } from "./policy";
export { authorizationRoutes as authorizationPlugin } from "./routes";
