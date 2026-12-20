import { describe, expect, test } from "bun:test";
import { ALL_PERMISSIONS, COMPANY_ROLES } from "../src/authorization/aegis-catalog";
import { type OrgRole, type PolicyActor, RulesPolicyService } from "../src/authorization/policy";

const p = new RulesPolicyService();
/** someone with this role in the target company, by the roles of day one */
const A = (orgRole: OrgRole | null): PolicyActor => ({
  admin: false,
  everyOrg: false,
  orgRole,
  perms: new Set(orgRole ? COMPANY_ROLES[orgRole] : []),
});
/** in a group of Aegis that gives every permission, but not full access */
const staff = (): PolicyActor => ({ admin: false, everyOrg: true, orgRole: null, perms: new Set(ALL_PERMISSIONS) });
/** "Administrador total" */
const admin = (): PolicyActor => ({ ...staff(), admin: true });
const deny = (d: { allow: boolean }) => expect(d.allow).toBe(false);
const allow = (d: { allow: boolean }) => expect(d.allow).toBe(true);
const rule = (d: any) => d.rule;

describe("org-level catalog", () => {
  test("only through Aegis: create/suspend orgs, entitlements, catalog", () => {
    for (const f of [p.createOrg, p.suspendOrg, p.manageEntitlements, p.manageCatalog]) {
      allow(f(admin()));
      allow(f(staff()));
      deny(f(A("OWNER")));
      deny(f(A(null)));
    }
  });
  test("org OWNER may update own org, ADMIN may not", () => {
    allow(p.updateOrg(A("OWNER")));
    deny(p.updateOrg(A("ADMIN")));
    deny(p.updateOrg(A("MEMBER")));
  });
});

describe("tenant isolation", () => {
  test("a non-member non-staff actor can do nothing", () => {
    deny(p.inviteMember(A(null), "MEMBER"));
    deny(p.changeOrgRole(A(null), { orgRole: "MEMBER", activeOwners: 2 }, "ADMIN"));
    deny(p.disableMember(A(null), { orgRole: "MEMBER", activeOwners: 2 }));
    deny(p.assignAppRoles(A(null), { orgRole: "MEMBER" }, []));
  });
  test("owner of ANOTHER org has no rights here (facts say orgRole null)", () => {
    deny(p.inviteMember(A(null), "MEMBER"));
  });
});

describe("invitations / no escalation", () => {
  test("OWNER can grant any role", () => {
    for (const r of ["OWNER", "ADMIN", "MEMBER"] as const) allow(p.inviteMember(A("OWNER"), r));
  });
  test("ADMIN can only invite MEMBER", () => {
    allow(p.inviteMember(A("ADMIN"), "MEMBER"));
    expect(rule(p.inviteMember(A("ADMIN"), "ADMIN"))).toBe("admin_cannot_grant_admin_or_owner");
    deny(p.inviteMember(A("ADMIN"), "OWNER"));
  });
  test("MEMBER cannot invite", () => deny(p.inviteMember(A("MEMBER"), "MEMBER")));
  test("who holds it in Aegis may, in any org", () => {
    allow(p.inviteMember(staff(), "OWNER"));
  });
});

describe("role changes and last-owner protection", () => {
  const t = (orgRole: OrgRole, activeOwners: number) => ({ orgRole, activeOwners });
  test("ADMIN cannot change org roles", () => deny(p.changeOrgRole(A("ADMIN"), t("MEMBER", 2), "ADMIN")));
  test("OWNER can demote another owner when others remain", () => allow(p.changeOrgRole(A("OWNER"), t("OWNER", 2), "ADMIN")));
  test("last owner cannot be demoted", () => expect(rule(p.changeOrgRole(A("OWNER"), t("OWNER", 1), "MEMBER"))).toBe("last_owner"));
  test("keeping OWNER as OWNER is fine even if last", () => allow(p.changeOrgRole(A("OWNER"), t("OWNER", 1), "OWNER")));
  test("staff cannot demote the last owner of a client org either", () => deny(p.changeOrgRole(staff(), t("OWNER", 1), "ADMIN")));
});

describe("suspend / remove", () => {
  const t = (orgRole: OrgRole, activeOwners = 2) => ({ orgRole, activeOwners });
  test("ADMIN can suspend MEMBER only", () => {
    allow(p.disableMember(A("ADMIN"), t("MEMBER")));
    expect(rule(p.disableMember(A("ADMIN"), t("OWNER")))).toBe("admin_cannot_touch_admin_or_owner");
    deny(p.disableMember(A("ADMIN"), t("ADMIN")));
  });
  test("OWNER can suspend anyone but the last owner (incl. self)", () => {
    allow(p.disableMember(A("OWNER"), t("ADMIN")));
    allow(p.disableMember(A("OWNER"), t("OWNER", 2)));
    expect(rule(p.disableMember(A("OWNER"), t("OWNER", 1)))).toBe("last_owner");
  });
  test("MEMBER cannot", () => deny(p.disableMember(A("MEMBER"), t("MEMBER"))));
});

describe("access to Aegis", () => {
  test("managing it needs permissions:manage, and every permission that moves", () => {
    const support = { ...A(null), perms: new Set(["permissions:manage", "users:read"]) };
    allow(p.manageAegis(support));
    deny(p.manageAegis(A("OWNER")));
    allow(p.giveAegis(support, ["users:read"]));
    expect(rule(p.giveAegis(support, ["users:read", "users:delete"]))).toBe("aegis_escalation");
  });
  test("full access is given, taken and touched only by an admin, whatever the permissions", () => {
    for (const ch of [
      { was: false, next: true },
      { was: true, next: false },
      { was: true, next: true },
    ]) {
      deny(p.changeAegisAccess(staff(), ch));
      allow(p.changeAegisAccess(admin(), ch));
    }
    allow(p.changeAegisAccess(staff(), { was: false, next: false }));
  });
});

describe("app role assignment", () => {
  const roles = (...r: Array<[boolean, boolean]>) => r.map(([delegable, entitled]) => ({ delegable, entitled }));
  test("OWNER assigns any role of an entitled app", () => allow(p.assignAppRoles(A("OWNER"), { orgRole: "MEMBER" }, roles([false, true]))));
  test("nobody assigns roles of a non-entitled app", () => {
    expect(rule(p.assignAppRoles(A("OWNER"), { orgRole: "MEMBER" }, roles([true, false])))).toBe("app_not_entitled");
    deny(p.assignAppRoles(staff(), { orgRole: "MEMBER" }, roles([true, false])));
  });
  test("ADMIN only touches delegable roles", () => {
    allow(p.assignAppRoles(A("ADMIN"), { orgRole: "MEMBER" }, roles([true, true], [true, true])));
    expect(rule(p.assignAppRoles(A("ADMIN"), { orgRole: "MEMBER" }, roles([true, true], [false, true])))).toBe("role_not_delegable");
  });
  test("ADMIN cannot touch an OWNER's access", () =>
    expect(rule(p.assignAppRoles(A("ADMIN"), { orgRole: "OWNER" }, roles([true, true])))).toBe("admin_cannot_touch_owner"));
  test("MEMBER cannot assign", () => deny(p.assignAppRoles(A("MEMBER"), { orgRole: "MEMBER" }, roles([true, true]))));
  test("empty diff is allowed for admins", () => allow(p.assignAppRoles(A("ADMIN"), { orgRole: "MEMBER" }, [])));
});

describe("global user suspension", () => {
  test("people with access to Aegis only by an admin; everyone else by who holds the permission", () => {
    allow(p.suspendUser(staff(), false));
    expect(rule(p.suspendUser(staff(), true))).toBe("only_admin_touches_aegis_people");
    allow(p.suspendUser(admin(), true));
    deny(p.suspendUser(A("OWNER"), false));
  });
});

describe("assert()", () => {
  test("throws 403 and reports the rule", () => {
    const seen: string[] = [];
    const q = new RulesPolicyService((r) => seen.push(r));
    expect(() => q.assert(q.createOrg(A("OWNER")))).toThrow("Forbidden");
    expect(seen).toEqual(["no_orgs_create"]);
    expect(() => q.assert(q.updateOrg(A("OWNER")))).not.toThrow();
  });
});

describe("per-member permission grants", () => {
  test("only an org OWNER or who holds it in Aegis grants permissions directly; never for a non-entitled app", () => {
    allow(p.grantPermissions(A("OWNER"), true));
    allow(p.grantPermissions(staff(), true));
    expect(rule(p.grantPermissions(A("ADMIN"), true))).toBe("not_org_owner");
    deny(p.grantPermissions(A("MEMBER"), true));
    expect(rule(p.grantPermissions(A("OWNER"), false))).toBe("app_not_entitled");
  });
});
