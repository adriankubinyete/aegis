import { expect, test } from "bun:test";
import { ALL_PERMISSIONS } from "../src/authorization/aegis-catalog";
import { defaultPerms } from "../src/authorization/aegis-defaults";

const has = (a: Parameters<typeof defaultPerms>[0], p: string) => defaultPerms(a).has(p as never);

test("day one: each role holds what it could do before the permissions existed", () => {
  const member = { platformRole: null, orgRole: "MEMBER", targetIsPlatform: false } as const;
  expect([...defaultPerms(member)]).toEqual(["members:read"]);
  const owner = { platformRole: null, orgRole: "OWNER", targetIsPlatform: false } as const;
  expect(has(owner, "members.roles:manage")).toBe(true);
  expect(has(owner, "audit:read")).toBe(true); // asked for: an org owner reads its own audit
  expect(has(owner, "orgs:create")).toBe(false); // platform scope: never through a client org
  const admin = { platformRole: null, orgRole: "ADMIN", targetIsPlatform: false } as const;
  expect(has(admin, "members:invite")).toBe(true);
  expect(has(admin, "members.roles:manage")).toBe(false);
});

test("staff hold everything in client orgs, nothing extra inside the platform org; the platform owner holds all", () => {
  const staffOnClient = { platformRole: "ADMIN", orgRole: null, targetIsPlatform: false } as const;
  expect(defaultPerms(staffOnClient).size).toBe(ALL_PERMISSIONS.length);
  const staffOnPlatform = { platformRole: "ADMIN", orgRole: "ADMIN", targetIsPlatform: true } as const;
  expect(has(staffOnPlatform, "members.roles:manage")).toBe(false); // cannot promote themselves to platform owner
  expect(has(staffOnPlatform, "orgs:create")).toBe(false);
  const platformOwner = { platformRole: "OWNER", orgRole: "OWNER", targetIsPlatform: true } as const;
  expect(defaultPerms(platformOwner).size).toBe(ALL_PERMISSIONS.length);
});
