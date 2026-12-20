# Aegis permissions: Aegis as an application of itself

> Replaced by `2026-12-19-access-groups-design.md`: Aegis is no longer an organization nor an application.

Status: proposed (2026-12-15). Decision taken: option 1 (organization roles become editable Aegis roles).

## Why

Today who may do what in the console is fixed in code (`authorization/policy.ts`): platform staff (OWNER/ADMIN of
the platform org) may do everything; inside a client org, the OWNER, ADMIN and MEMBER roles have fixed powers.
An org OWNER cannot read the audit of their own company or list its users, and nobody can give one person a
single power (for example, "read the audit") without giving them a whole role. The user wants a permission layer
for the console itself, configured with the same tools as every other application.

## Goals

- Every console and management action is decided by a permission, not by a role name in code.
- The permissions are configured in the Aegis UI that already exists for apps: roles, the role x permission matrix,
  member access, exceptions. Every change is audited with the events that already exist.
- An org OWNER sees and manages their own company (members, its users, its audit, its icon) without being staff.
- A permission held in a client org applies to that org only. A permission held in the platform org applies to
  every client org, plus the platform-only actions.
- The console shows only what the person may do (no button that answers "sem permissão").

## Non-goals

- Per-org custom roles. Roles belong to an application, so the Aegis roles are the same set for every org; only
  platform staff edit them. (Possible later, not now.)
- Putting Aegis permissions in OIDC tokens. The console uses its session; other apps do not need them.
- Changing how other applications' permissions work.

## Anti-goals (a failure even if it "works")

- Anyone can lock the platform out (remove the last person who can manage permissions).
- Anyone gives away a power they do not hold themselves (escalation).
- A permission from one client org works in another org.
- A slower `/token` or sign-in: the checks are per management request only.

## Approaches considered

1. **Org roles become Aegis roles, seeded and editable (chosen).** One system to understand. OWNER, ADMIN and MEMBER
   stay as the org-role values (they carry the invariants below) but what each may do comes from the Aegis roles
   "Dono", "Administrador" and "Membro", editable in the matrix. New roles ("Auditor") can be added and given to
   members through the usual app access.
2. Org roles stay fixed and Aegis permissions only add powers. Faster, but two systems ("is owner, or has the
   permission?"), and the power of an org ADMIN can never be reduced. Rejected by the user.
3. A separate RBAC table only for the console. Duplicates roles, matrix, grants and audit that already exist. Rejected.

## Design

### The `aegis` application

- A bootstrap step registers an application with slug `aegis` (not an OIDC client anyone signs in to: no redirect
  URIs needed; it is flagged `system` so it cannot be deleted, renamed or have its slug reused). Every org is
  entitled to it automatically, including new orgs.
- Its permissions (`aegis:<resource>:<action>`, resources may be dotted):

| Permission                                                                      | Scope                                    | Today's rule it replaces                                |
| ------------------------------------------------------------------------------- | ---------------------------------------- | ------------------------------------------------------- |
| `aegis:orgs:create`                                                             | platform                                 | staff                                                   |
| `aegis:orgs:update`                                                             | org                                      | org OWNER                                               |
| `aegis:orgs:suspend`                                                            | platform                                 | staff                                                   |
| `aegis:orgs.entitlements:manage`                                                | platform                                 | staff                                                   |
| `aegis:catalog:read` / `aegis:catalog:manage`                                   | platform                                 | staff (apps, roles, permissions, secrets, icons)        |
| `aegis:users:read`                                                              | org (members only) / platform (everyone) | staff                                                   |
| `aegis:users:suspend`, `aegis:users.factors:reset`, `aegis:users.avatar:manage` | platform                                 | staff                                                   |
| `aegis:members:read`                                                            | org                                      | any active member                                       |
| `aegis:members:invite`                                                          | org                                      | org ADMIN (MEMBER only) / OWNER                         |
| `aegis:members:manage`                                                          | org                                      | org OWNER (role change), ADMIN (suspend/remove MEMBERs) |
| `aegis:access:assign`                                                           | org                                      | org ADMIN (delegable roles) / OWNER                     |
| `aegis:access.grants:manage`                                                    | org                                      | org OWNER (direct permission exceptions)                |
| `aegis:audit:read`                                                              | org (its events) / platform (all)        | staff                                                   |
| `aegis:health:read`                                                             | platform                                 | staff                                                   |
| `aegis:permissions:manage`                                                      | platform                                 | staff (edit the Aegis roles themselves)                 |

- Seeded roles, with today's powers (so nothing changes for anyone on day one):
  - **Dono**: everything with org scope.
  - **Administrador**: `members:read`, `members:invite`, `members:manage`, `access:assign`.
  - **Membro**: `members:read`.
  - **Equipe da plataforma** and **Dono da plataforma** (held through the platform org): every permission; the
    platform owner one is the lockout floor (below).

### Who holds what

- A member's effective Aegis permissions in org X = the permissions of the Aegis role matching their org role
  (OWNER -> Dono, ADMIN -> Administrador, MEMBER -> Membro) + the Aegis roles and exceptions in their app access
  to `aegis` in X.
- Held through the platform org: they apply to every client org and to platform-scope permissions. Inside the
  platform org itself only the real platform membership counts (as today: staff are not OWNER of the platform org).
- `orgRole` stays on `OrgMember`. It is the built-in assignment of Dono/Administrador/Membro and carries the
  invariants; editing those roles in the matrix changes what the value means everywhere.

### Invariants kept in code (never configurable)

- An org always keeps one active OWNER (`last_owner`).
- A platform OWNER always holds every Aegis permission; the "Dono da plataforma" role cannot lose a permission and
  the last platform OWNER cannot be removed or demoted.
- No escalation: to give a role, an exception, or an org role, the actor must hold every permission it carries,
  in that scope. Today's special cases (ADMIN cannot touch OWNER, only delegable roles for ADMINs) stay as rules.
- Only a platform OWNER touches platform OWNER/ADMIN accounts (suspend, reset factors).
- Nobody resets their own factors through the admin route.

### API

- `PolicyService` becomes a check on facts: `can(actor, permission, orgId | "platform")`, plus the invariant
  checks above. Route guards use it (`g.can("aegis:audit:read")`) instead of `g.staff`; the decision is computed
  per request from memberships (never cached: CLAUDE.md forbids caching memberships and claims).
- `GET /admin/me/permissions?orgId=` returns the effective permission keys of the signed-in person in that org
  (or platform). The console uses it instead of the staff probe to show menus, pages and buttons.
- Lists that today are staff-only answer by scope: `/admin/users?orgId=` and `/admin/audit?orgId=` work for whoever
  holds the permission in that org; without `orgId`, platform scope is required.
- Denials keep returning `403` with the rule name in the metrics.

### Console

- Menu, pages and buttons follow `/admin/me/permissions` for the org chosen in the top bar ("Ver como").
- The `aegis` app shows in Aplicativos like any other (its matrix edits the Aegis roles), badged "Sistema", with
  delete and slug changes disabled.
- "Usuários" for an org OWNER = the users of their company.

### Migration and rollout

- One migration plus a bootstrap step: create the `aegis` app, its permissions and roles, entitle every org.
  Idempotent; safe on every boot (like the platform org bootstrap today).
- The policy tests that exist today stay and must pass unchanged on day one (same powers, new mechanism); new
  tests cover each permission, the scope rules, escalation and the lockout floor.
- Order: (1) model + bootstrap, (2) policy on permissions with the old tests green, (3) routes move from
  `g.staff` to permission guards, (4) `/admin/me/permissions` and the console, (5) org-scoped users and audit.

## Left to the builder

- Exact names of a few permissions (e.g. split `catalog:manage` per resource) as long as the table's scopes hold.
- How the per-request permission set is computed (one query per request is fine).
- The UI copy for the "Sistema" badge and disabled actions.
