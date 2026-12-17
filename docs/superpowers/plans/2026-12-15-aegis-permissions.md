# Aegis permissions Implementation Plan

> Executed inline (the user asked to build it and test afterwards). No commits unless the user asks.

**Goal:** console and management actions are decided by `aegis:*` permissions held through the system app `aegis`.

**Spec:** `docs/superpowers/specs/2026-12-15-aegis-permissions-design.md`

**Architecture:** `PolicyActor` gains `perms` (the actor's effective Aegis permissions in the target scope). The pure
policy checks permissions for the gates and keeps the role-relative invariants. When `perms` is absent it is the
seeded default for the actor's roles, so the existing policy unit tests prove "day one = today". An
`AegisPermissionsService` computes `perms` from memberships, the system roles and the member's access to `aegis`.

## Global Constraints

- Never cache memberships, claims or effective permissions (CLAUDE.md).
- Every existing test stays green without edits, except tests that assert a power the user asked to add
  (org OWNER reads its users and audit).
- Platform OWNER always holds every permission (code, not data). Inside the platform org only the org-role mapping
  counts (no platform-held permission there: that would let staff ADMINs promote themselves).
- Permissions with platform scope count only when held through the platform org.

## Review Focus

- A permission given through a client org's `aegis` access must not work in another org or at platform scope.
- Staff ADMIN must not gain powers inside the platform org (role change, owner) through `aegis` access there.
- Giving an `aegis` role or exception needs every permission it carries (no escalation).
- The `aegis` app: no slug change, no delete, no entitlement removal, no new/deleted permissions, system roles
  cannot be deleted.
- A brand-new org gets the `aegis` entitlement.

## Tasks

1. **Model + catalog + bootstrap.** Migration: `Application.system`, `Role.systemKey` (unique per app). `aegis/catalog.ts`:
   permission list with scope, system role keys (OWNER, ADMIN, MEMBER, STAFF) and seeds. Bootstrap creates or
   completes the app, permissions and roles (seeds only on creation) and entitles every org; `orgs.create` entitles
   the new org. Test: boot twice, app + roles + entitlements exist once; an edited role keeps its edit.
2. **Effective permissions.** `AegisPermissionsService.scope(userId, org | null)`. Tests: owner of a client org,
   staff ADMIN on a client org and on the platform org, client-org access giving a platform permission (ignored),
   platform OWNER (all), suspended membership (none).
3. **Policy on permissions.** `PolicyActor.perms?`; rules check permissions + invariants; `facts`/`platformFacts` fill
   `perms`. Gate: all existing tests green.
4. **Routes.** `g.staff` -> `g.can(permission)` (platform scope); users and audit accept `orgId` with org scope.
   System app protections; escalation checks for `aegis` access, grants and invite roles. Tests per Review Focus.
5. **`GET /admin/me/permissions?orgId=`** and the console: menu, pages and buttons from it; "Sistema" badge.
