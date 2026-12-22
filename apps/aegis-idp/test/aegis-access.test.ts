import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { ALL_PERMISSIONS, COMPANY_ROLES } from "../src/authorization/aegis-catalog";
import { bootstrap } from "../src/bootstrap";
import { Client, type Ctx, giveAegis, setup } from "./helpers";

// Who may act in Aegis itself: full access, access groups, and what each role may do in its company. Nobody gives a
// power they do not hold, and Aegis never ends without someone with full access.
let c: Ctx, owner: Client;
const OWNER = ["owner@example.com", "owner-password-123"] as const;
const PASS = "a-good-password-1";
const f = { acme: "", globex: "", root: "" };
const ok = (r: { statusCode: number; body: string }, code = 200) => expect(r.statusCode, r.body).toBe(code);
const person = async (email: string) => {
  const u = await c.services.users.create({ email, name: email });
  await c.services.credentials.setPassword(u.id, PASS);
  return u.id;
};
const login = (email: string) => new Client(c.app).login(email, PASS);
const set = (by: Client, id: string, admin: boolean, groupIds: string[] = []) =>
  by.req("PUT", `/admin/aegis/people/${id}`, { json: { admin, groupIds } });
const group = async (name: string, permissions: string[], by = owner) => {
  const r = await by.req("POST", "/admin/aegis/groups", { json: { name, permissions } });
  ok(r, 201);
  return r.json().id as string;
};
const scope = async (u: string, org: string | null = null) => [...(await c.services.aegisPerms.scope(u, org))].sort();

beforeAll(async () => {
  c = await setup();
  owner = await new Client(c.app).login(...OWNER);
  f.root = (await c.services.users.byEmail(OWNER[0]))!.id;
  f.acme = (await owner.req("POST", "/admin/orgs", { json: { slug: "acme", name: "Acme" } })).json().id;
  f.globex = (await owner.req("POST", "/admin/orgs", { json: { slug: "globex", name: "Globex" } })).json().id;
});
afterAll(() => c.app.close());

test("boot: the first account has full access, and there is no Aegis organization nor application", async () => {
  await bootstrap(c.services, c.env, { info: () => {} }); // a second boot changes nothing
  expect((await owner.req("GET", "/admin/aegis/people")).json()).toMatchObject([
    { userId: f.root, email: OWNER[0], admin: true, fixed: true, groupIds: [] },
  ]);
  expect((await owner.req("GET", "/admin/apps")).json().items).toEqual([]);
  expect((await owner.req("GET", "/admin/orgs")).json().items.map((o: { slug: string }) => o.slug)).toEqual(["acme", "globex"]);
  expect(await scope(f.root)).toEqual([...ALL_PERMISSIONS].sort());
  // its keys start every permission of Aegis
  ok(await owner.req("POST", "/admin/apps", { json: { slug: "aegis", name: "A", redirectUris: ["https://x.test/cb"] } }), 409);
});

describe("groups", () => {
  test("what a person may do is the sum of their groups, in Aegis and in every organization, at once", async () => {
    const u = await person("sum@a.test");
    const support = await group("Suporte", ["users:read", "members:read"]);
    const apps = await group("Aplicativos", ["catalog:read", "catalog:manage"]);
    ok(await set(owner, u, false, [support, apps]));
    const sum = ["catalog:manage", "catalog:read", "members:read", "users:read"];
    expect(await scope(u)).toEqual(sum);
    expect(await scope(u, f.globex)).toEqual(sum);
    const b = await login("sum@a.test");
    ok(await b.req("GET", "/admin/users"));
    ok(await b.req("GET", `/admin/orgs/${f.acme}/members`));
    ok(await b.req("POST", "/admin/orgs", { json: { slug: "no", name: "No" } }), 403);

    ok(await owner.req("PATCH", `/admin/aegis/groups/${support}`, { json: { permissions: ["members:read"] } }));
    ok(await b.req("GET", "/admin/users"), 403); // the next request
    ok(await set(owner, u, false, []));
    expect(await scope(u)).toEqual([]);
    expect(await c.services.aegisPerms.hasAccess(u)).toBe(false);
    ok(await b.req("GET", `/admin/orgs/${f.acme}`), 404);

    const ev = (await owner.req("GET", "/admin/audit?action=aegis.access.set")).json().items[0];
    expect(ev).toMatchObject({ targetId: u, metadata: { member: "sum@a.test", admin: false, removed: ["Aplicativos", "Suporte"] } });
  });
  test("deleting a group takes the access of who was only in it", async () => {
    const [one, two] = [await person("one@a.test"), await person("two@a.test")];
    const gone = await group("Vai sair", ["health:read"]);
    const stays = await group("Fica", ["users:read"]);
    ok(await set(owner, one, false, [gone]));
    ok(await set(owner, two, false, [gone, stays]));
    ok(await owner.req("DELETE", `/admin/aegis/groups/${gone}`));
    expect(await c.services.aegisPerms.hasAccess(one)).toBe(false);
    expect(await scope(two)).toEqual(["users:read"]);
  });
  test("bounded: known permissions, a name of its own, no empty group", async () => {
    const post = (json: object) => owner.req("POST", "/admin/aegis/groups", { json });
    ok(await post({ name: "x", permissions: ["users:everything"] }), 400);
    ok(await post({ name: "x", permissions: [] }), 400);
    ok(await post({ name: "x".repeat(61), permissions: ["users:read"] }), 400);
    ok(await post({ name: "  ", permissions: ["users:read"] }), 400);
    ok(await post({ name: "Fica", permissions: ["users:read"] }), 409);
    ok(await set(owner, await person("unknown@a.test"), false, [crypto.randomUUID()]), 422);
    ok(await set(owner, crypto.randomUUID(), true), 404);
  });
  test("access to something else does not open the organizations", async () => {
    const u = await person("health@a.test");
    await giveAegis(c, u, ["health:read"]);
    const b = await login("health@a.test");
    ok(await b.req("GET", "/admin/health"));
    ok(await b.req("GET", `/admin/orgs/${f.acme}`), 404);
    expect((await b.req("GET", "/admin/orgs")).json().items).toEqual([]);
  });
});

describe("no escalation", () => {
  test("without permissions:manage nothing of it is even read", async () => {
    await giveAegis(c, await person("plain@a.test"), ["users:read", "orgs:create"]);
    const b = await login("plain@a.test");
    for (const url of ["people", "groups", "company-roles"]) ok(await b.req("GET", `/admin/aegis/${url}`), 403);
    ok(await set(b, f.root, false), 403);
    ok(await b.req("PUT", "/admin/aegis/company-roles/MEMBER", { json: { permissions: ["members:read"] } }), 403);
  });
  test("with it, only permissions they hold are given or taken; never full access", async () => {
    const id = await person("manager@a.test");
    const mine = (await giveAegis(c, id, ["permissions:manage", "users:read", "members:read"]))!;
    const b = await login("manager@a.test");
    const strong = await group("Forte", ["users:delete"]);
    const friend = await person("friend@a.test");
    ok(await set(b, friend, false, [strong]), 403);
    ok(await set(b, id, false, [mine, strong]), 403);
    ok(await set(b, friend, true), 403);
    ok(await set(b, id, true), 403);
    ok(await set(b, f.root, false), 403);
    ok(await b.req("POST", "/admin/aegis/groups", { json: { name: "Meu", permissions: ["users:read", "users:delete"] } }), 403);
    ok(await b.req("PATCH", `/admin/aegis/groups/${mine}`, { json: { permissions: ["permissions:manage", "users:delete"] } }), 403);
    ok(await b.req("DELETE", `/admin/aegis/groups/${strong}`), 403);
    ok(await b.req("PUT", "/admin/aegis/company-roles/MEMBER", { json: { permissions: ["members:read", "orgs:update"] } }), 403);
    // within what they hold
    const weak = await group("Fraco", ["users:read"], b);
    ok(await set(b, friend, false, [weak]));
    ok(await set(owner, friend, false, [weak, strong]));
    ok(await set(b, friend, false, []), 403); // it would take users:delete away
    ok(await set(b, friend, false, [strong]));
  });
  test("who has access to Aegis is touched only by someone with full access", async () => {
    const target = await person("inside@a.test");
    await giveAegis(c, target, ["health:read"]);
    await giveAegis(c, await person("support@a.test"));
    const b = await login("support@a.test");
    ok(await b.req("POST", `/admin/users/${target}/suspend`), 403);
    ok(await b.req("DELETE", `/admin/users/${target}`), 403);
    ok(await b.req("POST", `/admin/users/${target}/password-link`, { json: { delivery: "link" } }), 403);
    // suspended, the account still has its access waiting: it stays out of their reach
    ok(await owner.req("POST", `/admin/users/${target}/suspend`));
    ok(await b.req("POST", `/admin/users/${target}/unsuspend`), 403);
  });
  test("a password link made before someone entered Aegis does not open the account after", async () => {
    const id = await person("linked@a.test");
    const link = (await owner.req("POST", `/admin/users/${id}/password-link`, { json: { delivery: "link" } })).json().link as string;
    ok(await set(owner, id, true));
    const redeem = { token: link.split("#")[1], password: "someone-elses-1" };
    ok(await new Client(c.app).req("POST", "/password/redeem", { json: redeem }), 410);
    ok(await set(owner, id, false));
  });
});

describe("someone always has full access", () => {
  test("the first account keeps it; another one may lose it, also by their own hand", async () => {
    ok(await set(owner, f.root, false), 409);
    const id = await person("second@a.test");
    ok(await set(owner, id, true));
    ok(await set(await login("second@a.test"), id, false));
    expect(await c.services.aegisPerms.hasAccess(id)).toBe(false);
  });
  test("the last one that can sign in cannot be deleted", async () => {
    const id = await person("third@a.test");
    ok(await set(owner, id, true));
    const b = await login("third@a.test");
    await c.services.db.user.update({ where: { id }, data: { status: "SUSPENDED" } });
    await expect(c.services.aegisPerms.assertNotLastAdmin(f.root)).rejects.toThrow("at least one person");
    await c.services.db.user.update({ where: { id }, data: { status: "ACTIVE" } });
    await c.services.aegisPerms.assertNotLastAdmin(f.root);
    void b;
    ok(await set(owner, id, false));
  });
});

describe("the roles of a company", () => {
  const setRole = (role: string, permissions: string[]) =>
    owner.req("PUT", `/admin/aegis/company-roles/${role}`, { json: { permissions } });
  test("seeded from the code; they count in their company only, and an edit counts at once and survives a boot", async () => {
    const roles = (await owner.req("GET", "/admin/aegis/company-roles")).json() as {
      role: keyof typeof COMPANY_ROLES;
      permissions: string[];
    }[];
    for (const r of roles) expect(r.permissions.sort()).toEqual([...COMPANY_ROLES[r.role]].sort());
    const u = await person("boss@a.test");
    const m = await c.services.orgs.addMember(f.acme, u, "OWNER");
    expect(await scope(u, f.acme)).toEqual([...COMPANY_ROLES.OWNER].sort());
    expect(await scope(u, f.globex)).toEqual([]);
    expect(await scope(u)).toEqual([]);
    const plain = await person("member@a.test");
    await c.services.orgs.addMember(f.acme, plain, "MEMBER");
    ok(await setRole("MEMBER", ["members:read", "members:invite"]));
    expect(await scope(plain, f.acme)).toEqual(["members:invite", "members:read"]);
    await bootstrap(c.services, c.env, { info: () => {} });
    expect(await scope(plain, f.acme)).toEqual(["members:invite", "members:read"]);
    ok(await setRole("MEMBER", ["members:read"]));
    ok(await setRole("MEMBER", ["members:read", "orgs:create"]), 400); // about Aegis as a whole: never through a company

    await c.services.db.orgMember.update({ where: { id: m.id }, data: { status: "SUSPENDED" } });
    expect(await scope(u, f.acme)).toEqual([]);
    await c.services.db.orgMember.update({ where: { id: m.id }, data: { status: "ACTIVE" } });
    await c.services.db.organization.update({ where: { id: f.acme }, data: { status: "SUSPENDED" } });
    expect(await scope(u, f.acme)).toEqual([]);
    await c.services.db.organization.update({ where: { id: f.acme }, data: { status: "ACTIVE" } });
  });
  test("a role is given only by someone holding all its powers", async () => {
    // the role ADMIN gains "change roles" and nothing else: still no owner made by an ADMIN
    ok(await setRole("ADMIN", [...COMPANY_ROLES.ADMIN, "members.roles:manage"]));
    const id = await person("admin@a.test");
    const m = await c.services.orgs.addMember(f.globex, id, "ADMIN");
    const boss = await c.services.orgs.addMember(f.globex, await person("boss2@a.test"), "OWNER");
    await c.services.orgs.addMember(f.globex, await person("boss3@a.test"), "OWNER");
    const plain = await c.services.orgs.addMember(f.globex, await person("m2@a.test"), "MEMBER");
    const b = await login("admin@a.test");
    const url = `/admin/orgs/${f.globex}/members`;
    ok(await b.req("PATCH", `${url}/${m.id}`, { json: { orgRole: "OWNER" } }), 403);
    ok(await b.req("PATCH", `${url}/${boss.id}`, { json: { orgRole: "MEMBER" } }), 403);
    ok(await b.req("POST", `${url}/${boss.id}/suspend`), 403);
    ok(await b.req("POST", `/admin/orgs/${f.globex}/invitations`, { json: { email: "o@a.test", orgRole: "OWNER" } }), 403);
    ok(await b.req("PATCH", `${url}/${plain.id}`, { json: { orgRole: "ADMIN" } })); // like them
    ok(await setRole("ADMIN", [...COMPANY_ROLES.ADMIN]));
  });
  test("GET /admin/me/permissions: in an org, or in Aegis; strangers get 404", async () => {
    const perms = async (cl: Client, q: string) => (await cl.req("GET", `/admin/me/permissions${q}`)).json().permissions;
    const b = await login("member@a.test");
    expect(await perms(b, `?orgId=${f.acme}`)).toEqual(["aegis:members:read"]);
    expect(await perms(b, "")).toEqual([]);
    expect(await perms(owner, "")).toContain("aegis:orgs:create");
    ok(await b.req("GET", `/admin/me/permissions?orgId=${f.globex}`), 404);
  });
});

test("the bootstrap account (SEED_OWNER_LOGIN) is never deleted nor suspended, even by another admin", async () => {
  const id = await person("second-admin@example.com");
  await giveAegis(c, id, "admin");
  const other = await login("second-admin@example.com");
  const seed = await c.services.users.byEmail(OWNER[0]);
  if (!seed) throw new Error("no seed account");
  const del = await other.req("DELETE", `/admin/users/${seed.id}`);
  ok(del, 409);
  expect(del.json().error.message).toBe("The bootstrap account cannot be deleted");
  ok(await other.req("POST", `/admin/users/${seed.id}/suspend`), 409);
  const bulk = await other.req("POST", "/admin/users/delete", { json: { userIds: [seed.id] } });
  expect(bulk.json().refused[0]?.message).toBe("The bootstrap account cannot be deleted");
  expect((await other.req("GET", `/admin/users/${seed.id}/overview`)).json().user.seed).toBe(true);
});
