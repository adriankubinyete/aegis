# Access groups, and Aegis without its own org and app

Replaces `2026-12-15-aegis-permissions-design.md`. Approved in a clickable mock on 2026-12-19.

## Why

The "Aegis" organization and the "Aegis" application (entitled to every org) made one question, "what may this person do in
Aegis?", depend on an org role, an app role, exceptions, and which org they were held in. Aegis is the system, so it is
neither.

## Model

- `AegisMember` (one row per person with access to Aegis): `admin` ("Administrador total": everything, in code) or at least
  one `AegisGroup`. No row = no access. There is no loose permission per person.
- `AegisGroup`: a name and a set of Aegis permission keys. What a person may do is the sum of their groups, at platform scope
  and in every organization.
- `CompanyRole`: what OWNER, ADMIN and MEMBER may do inside their own company (org-scope keys only), the same everywhere.
- `OrgGroup` (Suporte, Comercial...): belongs to one organization; opens applications (`OrgGroupApp`), with roles in each
  (`OrgGroupRole`), for its members (`OrgGroupMember`). Composite foreign keys keep all of it inside the org and the app.
- Access to an application = `AppAccess` (extra, only that person) **plus** every group. Claims are the union.
- `AppSuspension`: an application that stopped a person stops them whatever the groups say. A row of its own, because someone
  whose access comes from a group has no `AppAccess`.
- `Invitation.groupIds`: the groups the person joins on accepting.
- Removed: `Organization.kind`, `Application.system`, `Role.systemKey`.

## Rules

| Action                                                                          | Needs                                                                                                                                   |
| ------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| See or change people, groups, company roles of Aegis                            | `permissions:manage`                                                                                                                    |
| Give or take "Administrador total", or change someone who has it                | an admin                                                                                                                                |
| Put someone in a group, take them out, edit or delete a group                   | every permission involved, held by the actor                                                                                            |
| Change a company role                                                           | every permission added or removed, held by the actor                                                                                    |
| Take the last admin away, or the seeded account                                 | nobody (`409`)                                                                                                                          |
| Suspend, delete, reset the factors or the password of someone with Aegis access | an admin                                                                                                                                |
| Create, edit, delete a company group; put members in and out                    | `access:assign` there; without `access:assign_all`, only `delegable` roles and never an OWNER's membership (the rules of direct access) |
| Choose groups in an invitation                                                  | the same; checked again when the invitation is accepted                                                                                 |

Giving someone their first access to Aegis cancels their open password links: whoever holds one would own the account.
People with any Aegis access need a second factor and are subject to `STAFF_ALLOWED_IPS`, as platform members were.
Seeing every organization needs a permission about organizations, not only being in the Aegis list.

## Applications (`/v1`, tokens, webhooks)

Nothing to change in them. `member.updated` is also queued when a group, its applications, its roles or its members change.
Through `/v1` an application sees people who come from a group, with their roles. It cannot take away what a group of the
company gives (`409`); it can still stop the person for itself (`active: false`).

## Migration of production data

- active platform OWNER -> admin; active platform ADMIN -> a group with the name and permissions of the staff role;
  platform MEMBER (no powers today) -> nothing.
- the OWNER/ADMIN/MEMBER roles of the aegis app -> `CompanyRole`.
- the aegis app goes, with the extra Aegis roles and exceptions given inside companies (they have no equivalent).
- the platform org goes, **unless** it was entitled to another application: then it becomes an ordinary company, so nobody
  loses access to an application.
- open invitations to the platform org go with it.
- it fails, with nothing changed, when it finds an active platform OWNER and would end without an admin.
