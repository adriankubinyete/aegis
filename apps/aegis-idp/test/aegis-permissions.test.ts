import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { ALL_PERMISSIONS, SYSTEM_ROLES } from "../src/authorization/aegis-catalog";
import { bootstrap } from "../src/bootstrap";
import { Client, type Ctx, setup } from "./helpers";

let c: Ctx, owner: Client;
const OWNER = ["owner@falevox.com.br", "owner-password-123"] as const;
const silent = { info: () => {} };
const aegisApp = () => c.services.db.application.findUniqueOrThrow({ where: { slug: "aegis" } });

beforeAll(async () => {
  c = await setup();
  owner = await new Client(c.app).login(...OWNER);
});
afterAll(async () => {
  await c.app.close();
});

describe("the aegis system app", () => {
  test("boot creates it once, with every permission and the system roles, entitled to every org", async () => {
    await bootstrap(c.services, c.env, silent); // a second boot changes nothing
    const app = await aegisApp();
    expect(app.system).toBe(true);
    const perms = await c.services.db.permission.findMany({ where: { applicationId: app.id } });
    expect(perms).toHaveLength(ALL_PERMISSIONS.length);
    const roles = await c.services.db.role.findMany({ where: { applicationId: app.id }, include: { permissions: true } });
    expect(roles.map((r) => r.systemKey).sort()).toEqual(["ADMIN", "MEMBER", "OWNER", "STAFF"]);
    expect(roles.find((r) => r.systemKey === "MEMBER")!.permissions).toHaveLength(SYSTEM_ROLES.MEMBER.perms.length);
    const orgs = await c.services.db.organization.count();
    expect(await c.services.db.orgApplication.count({ where: { applicationId: app.id } })).toBe(orgs);
  });

  test("boot gives the Aegis app and the platform org the Aegis logo, served as a PNG; a picture set later is kept", async () => {
    const app = await aegisApp();
    expect(app.iconUpdatedAt).not.toBeNull();
    const icon = await c.app.inject({ method: "GET", url: `/apps/${app.clientId}/icon` });
    expect(icon.statusCode).toBe(200);
    expect(icon.headers["content-type"]).toContain("image/png");
    const platform = await c.services.db.organization.findFirstOrThrow({ where: { kind: "PLATFORM" } });
    expect(platform.iconUpdatedAt).not.toBeNull();
    // someone uploads another picture: the next boot leaves it alone
    await c.services.db.appIcon.update({ where: { applicationId: app.id }, data: { data: new Uint8Array([1, 2, 3]) } });
    await bootstrap(c.services, c.env, silent);
    expect((await c.services.db.appIcon.findUniqueOrThrow({ where: { applicationId: app.id } })).data).toEqual(new Uint8Array([1, 2, 3]));
  });

  test("no org can be cut off from Aegis: turning the system app off is a 409, and it stays on", async () => {
    const app = await aegisApp();
    const o = (await owner.req("POST", "/admin/orgs", { json: { slug: "keepaegis", name: "Keep" } })).json();
    expect((await owner.req("DELETE", `/admin/orgs/${o.id}/apps/${app.id}`)).statusCode).toBe(409);
    expect(await c.services.orgs.entitled(o.id, app.id)).toBe(true);
  });

  test("a new org is entitled to it at once", async () => {
    const o = (await owner.req("POST", "/admin/orgs", { json: { slug: "freshorg", name: "Fresh" } })).json();
    const app = await aegisApp();
    expect(await c.services.orgs.entitled(o.id, app.id)).toBe(true);
  });

  test("an edited system role keeps its edit across boots", async () => {
    const app = await aegisApp();
    const member = await c.services.db.role.findFirstOrThrow({ where: { applicationId: app.id, systemKey: "MEMBER" } });
    const before = await c.services.db.rolePermission.findMany({ where: { roleId: member.id } });
    await c.services.db.rolePermission.deleteMany({ where: { roleId: member.id } });
    await bootstrap(c.services, c.env, silent);
    expect(await c.services.db.rolePermission.count({ where: { roleId: member.id } })).toBe(0);
    // put it back: the roles are read on every request, so the tests below depend on the seeded Membro role
    await c.services.db.rolePermission.createMany({ data: before });
  });
});

describe("GET /admin/me/permissions", () => {
  test("what the signed-in person may do in an org, or at platform scope; strangers get 404", async () => {
    const org = (await owner.req("POST", "/admin/orgs", { json: { slug: "permsorg", name: "Perms" } })).json().id;
    const mk = async (email: string, role: "OWNER" | "MEMBER" | null) => {
      const u = await c.services.users.create({ email, name: email });
      await c.services.credentials.setPassword(u.id, "member-password-1");
      if (role) await c.services.orgs.addMember(org, u.id, role);
      return new Client(c.app).login(email, "member-password-1");
    };
    const member = await mk("m@perms.test", "MEMBER");
    const boss = await mk("o@perms.test", "OWNER");
    const stranger = await mk("x@perms.test", null);
    const perms = async (cl: Client, q = `?orgId=${org}`) => (await cl.req("GET", `/admin/me/permissions${q}`)).json().permissions;
    expect(await perms(member)).toEqual(["aegis:members:read"]);
    expect(await perms(boss)).toContain("aegis:members.roles:manage");
    expect(await perms(boss)).toContain("aegis:audit:read");
    expect(await perms(boss, "")).toEqual([]); // nothing at platform scope
    expect(await perms(owner, "")).toContain("aegis:orgs:create");
    expect((await stranger.req("GET", `/admin/me/permissions?orgId=${org}`)).statusCode).toBe(404);
  });
});
