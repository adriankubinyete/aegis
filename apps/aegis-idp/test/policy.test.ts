import { describe, expect, test } from "bun:test";
import { type OrgRole, type PolicyActor, RulesPolicyService } from "../src/authorization/policy";

const p = new RulesPolicyService();
const A = (orgRole: OrgRole | null, o: Partial<PolicyActor> = {}): PolicyActor => ({
  platformRole: null,
  orgRole,
  targetIsPlatform: false,
  ...o,
});
const staff = (r: OrgRole = "ADMIN") => A(null, { platformRole: r });
const deny = (d: { allow: boolean }) => expect(d.allow).toBe(false);
const allow = (d: { allow: boolean }) => expect(d.allow).toBe(true);
const rule = (d: any) => d.rule;

describe("org-level catalog", () => {
  test("only platform staff create/suspend orgs, entitlements, catalog", () => {
    for (const f of [p.createOrg, p.suspendOrg, p.manageEntitlements, p.manageCatalog]) {
      allow(f(staff("OWNER")));
      allow(f(staff("ADMIN")));
      deny(f(staff("MEMBER")));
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
    deny(p.inviteMember(A(null, { platformRole: null }), "MEMBER"));
  });
  test("platform MEMBER is not staff", () => {
    deny(p.inviteMember(staff("MEMBER"), "MEMBER"));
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
  test("platform staff act as OWNER in client orgs", () => {
    allow(p.inviteMember(staff("ADMIN"), "OWNER"));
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

describe("platform org is special", () => {
  const plat = (platformRole: OrgRole, orgRole = platformRole): PolicyActor => ({ platformRole, orgRole, targetIsPlatform: true });
  test("platform ADMIN is NOT owner-level inside the platform org", () => {
    deny(p.disableMember(plat("ADMIN"), { orgRole: "OWNER", activeOwners: 2 }));
    deny(p.inviteMember(plat("ADMIN"), "ADMIN"));
    allow(p.inviteMember(plat("ADMIN"), "MEMBER"));
  });
  test("platform OWNER manages platform org", () => allow(p.inviteMember(plat("OWNER"), "ADMIN")));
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
  test("platform ADMIN can suspend ordinary users but not platform staff", () => {
    allow(p.suspendUser(staff("ADMIN"), null));
    allow(p.suspendUser(staff("ADMIN"), "MEMBER"));
    expect(rule(p.suspendUser(staff("ADMIN"), "OWNER"))).toBe("admin_cannot_touch_platform_staff");
    deny(p.suspendUser(staff("ADMIN"), "ADMIN"));
  });
  test("platform OWNER can suspend anyone; non-staff nobody", () => {
    allow(p.suspendUser(staff("OWNER"), "OWNER"));
    allow(p.suspendUser(staff("OWNER"), "ADMIN"));
    deny(p.suspendUser(A("OWNER"), null));
    deny(p.suspendUser(staff("MEMBER"), null));
  });
});

describe("assert()", () => {
  test("throws 403 and reports the rule", () => {
    const seen: string[] = [];
    const q = new RulesPolicyService((r) => seen.push(r));
    expect(() => q.assert(q.createOrg(A("OWNER")))).toThrow("Forbidden");
    expect(seen).toEqual(["not_platform_staff"]);
    expect(() => q.assert(q.updateOrg(A("OWNER")))).not.toThrow();
  });
});

describe("per-member permission grants", () => {
  test("only an org OWNER or platform staff grant permissions directly; never for a non-entitled app", () => {
    allow(p.grantPermissions(A("OWNER"), true));
    allow(p.grantPermissions(staff(), true));
    expect(rule(p.grantPermissions(A("ADMIN"), true))).toBe("not_org_owner");
    deny(p.grantPermissions(A("MEMBER"), true));
    expect(rule(p.grantPermissions(A("OWNER"), false))).toBe("app_not_entitled");
    // inside the platform org only the real role counts
    deny(p.grantPermissions(A(null, { platformRole: "ADMIN", targetIsPlatform: true }), true));
  });
});
