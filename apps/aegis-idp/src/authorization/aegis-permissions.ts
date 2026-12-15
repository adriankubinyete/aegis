// What a person may do in the Aegis console, read from the database on every call (never cached: CLAUDE.md forbids
// caching memberships and claims). The system roles Dono/Administrador/Membro/Equipe are rows of the "aegis" app, so
// editing them in the matrix changes what everyone holds at once.
import type { Db } from "../database";
import { AEGIS_PERMISSIONS, type AegisPermission, ALL_PERMISSIONS } from "./aegis-catalog";
import type { AegisPermissionsService } from "./contract";

type Perm = { resource: string; action: string };
const KNOWN = new Set<string>(ALL_PERMISSIONS);

export class PrismaAegisPermissionsService implements AegisPermissionsService {
  constructor(private db: Db) {}

  /** the permissions of one system role (by key: OWNER, ADMIN, MEMBER, STAFF) */
  private async systemRole(key: string): Promise<Perm[]> {
    const role = await this.db.role.findFirst({
      where: { systemKey: key, application: { system: true } },
      select: { permissions: { select: { permission: { select: { resource: true, action: true } } } } },
    });
    return role?.permissions.map((p) => p.permission) ?? [];
  }

  async roleKeys(orgRole: "OWNER" | "ADMIN" | "MEMBER") {
    return (await this.systemRole(orgRole))
      .map((p) => `${p.resource}:${p.action}`)
      .filter((k) => AEGIS_PERMISSIONS[k as AegisPermission] === "org");
  }

  /**
   * - platform OWNER: everything, always (the lockout floor; code, not data);
   * - platform scope (`orgId` null): a platform ADMIN holds the "Equipe" role;
   * - inside the platform org: only the person's real role there (staff never promote themselves);
   * - a client org: staff hold the "Equipe" role; an active member of an active org holds the role of their org role,
   *   plus the Aegis roles and exceptions given to them in that org, org-scope permissions only.
   */
  async scope(userId: string, orgId: string | null): Promise<Set<AegisPermission>> {
    const platform = await this.db.orgMember.findFirst({
      where: { userId, status: "ACTIVE", user: { status: "ACTIVE" }, org: { kind: "PLATFORM", status: "ACTIVE" } },
      select: { orgRole: true },
    });
    if (platform?.orgRole === "OWNER") return new Set(ALL_PERMISSIONS);
    const out = new Set<AegisPermission>();
    const add = (perms: Perm[], orgScopeOnly: boolean) => {
      for (const p of perms) {
        const k = `${p.resource}:${p.action}`;
        if (KNOWN.has(k) && (!orgScopeOnly || AEGIS_PERMISSIONS[k as AegisPermission] === "org")) out.add(k as AegisPermission);
      }
    };
    const staff = platform?.orgRole === "ADMIN";
    if (!orgId) {
      if (staff) add(await this.systemRole("STAFF"), false);
      return out;
    }
    const org = await this.db.organization.findUnique({ where: { id: orgId }, select: { kind: true, status: true } });
    if (!org) return out;
    if (org.kind === "PLATFORM") {
      if (platform) add(await this.systemRole(platform.orgRole), true);
      return out;
    }
    if (staff) add(await this.systemRole("STAFF"), false);
    if (org.status !== "ACTIVE") return out;
    const member = await this.db.orgMember.findFirst({
      where: { orgId, userId, status: "ACTIVE", user: { status: "ACTIVE" } },
      select: { id: true, orgRole: true },
    });
    if (!member) return out;
    add(await this.systemRole(member.orgRole), true);
    const access = await this.db.appAccess.findFirst({
      where: { orgMemberId: member.id, entitlement: { application: { system: true } } },
      select: {
        roles: { select: { role: { select: { permissions: { select: { permission: { select: { resource: true, action: true } } } } } } } },
        permissions: { select: { permission: { select: { resource: true, action: true } } } },
      },
    });
    for (const r of access?.roles ?? [])
      add(
        r.role.permissions.map((p) => p.permission),
        true,
      );
    add(access?.permissions.map((p) => p.permission) ?? [], true);
    return out;
  }
}
