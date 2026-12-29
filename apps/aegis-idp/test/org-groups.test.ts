import { afterAll, beforeAll, beforeEach, describe, expect, test } from "bun:test";
import { Client, type Ctx, setup } from "./helpers";

// The access groups of a company: each opens applications, with roles, for the people in it. They add up with what a
// person was given directly, count everywhere direct access counts, and never go around the rules of giving roles.
let c: Ctx, owner: Client, boss: Client, admin: Client, plain: Client;
const PASS = "a-good-password-1";
const ok = (r: { statusCode: number; body: string }, code = 200) => expect(r.statusCode, r.body).toBe(code);
type AppT = { id: string; clientId: string; clientSecret: string; slug: string; roles: Record<string, string> };
let tv: AppT, crm: AppT, stranger: AppT;
const f: Record<string, string> = {};

const person = async (name: string, org?: string, role: "OWNER" | "ADMIN" | "MEMBER" = "MEMBER") => {
  const u = await c.services.users.create({ email: `${name}@g.test`, name });
  await c.services.credentials.setPassword(u.id, PASS);
  if (org) f[name] = (await c.services.orgs.addMember(org, u.id, role)).id;
  f[`${name}User`] = u.id;
  return new Client(c.app).login(`${name}@g.test`, PASS);
};
const makeApp = async (slug: string, roles: [string, boolean][]): Promise<AppT> => {
  const json = { slug, name: slug, redirectUris: ["https://x.test/cb"], confidential: true };
  const a = (await owner.req("POST", "/admin/apps", { json })).json();
  const out: AppT = { ...a, roles: {} };
  for (const [name, delegable] of roles)
    out.roles[name] = (await owner.req("POST", `/admin/apps/${a.id}/roles`, { json: { name, delegable } })).json().id;
  return out;
};
type Apps = { applicationId: string; roleIds: string[] }[];
const opens = (a: AppT, ...roles: string[]) => ({ applicationId: a.id, roleIds: roles.map((r) => a.roles[r]!) });
const make = (by: Client, name: string, apps: Apps, memberIds: string[] = [], org = f.acme) =>
  by.req("POST", `/admin/orgs/${org}/groups`, { json: { name, apps, memberIds } });
const join = (by: Client, g: string, member: string, on = true) =>
  by.req(on ? "PUT" : "DELETE", `/admin/orgs/${f.acme}/groups/${g}/members/${member}`);
const claims = (member: string, a: AppT) => c.services.authz.claimsFor(member, a);

beforeAll(async () => {
  c = await setup();
  owner = await new Client(c.app).login("owner@example.com", "owner-password-123");
  for (const slug of ["acme", "other"]) f[slug] = (await owner.req("POST", "/admin/orgs", { json: { slug, name: slug } })).json().id;
  tv = await makeApp("helpdesk", [
    ["agent", true],
    ["supervisor", false],
  ]);
  crm = await makeApp("crm", [["seller", true]]);
  stranger = await makeApp("stranger", [["x", true]]);
  for (const a of [tv, crm]) ok(await owner.req("PUT", `/admin/orgs/${f.acme}/apps/${a.id}`));
  boss = await person("boss", f.acme, "OWNER");
  admin = await person("admin", f.acme, "ADMIN");
  plain = await person("ana", f.acme);
  await person("leo", f.acme);
  await person("foreign", f.other, "OWNER");
});
afterAll(() => c.app.close());
beforeEach(async () => {
  await c.services.db.orgGroup.deleteMany();
  await c.services.db.appAccess.deleteMany();
  await c.services.db.appSuspension.deleteMany();
});

describe("the access adds up", () => {
  test("a group alone opens the application; two groups and a direct role are summed; leaving takes only its part", async () => {
    expect(await claims(f.ana!, tv)).toBeNull();
    const sup = (await make(boss, "Suporte", [opens(tv, "agent")], [f.ana!])).json().id;
    const com = (await make(boss, "Comercial", [opens(crm, "seller"), opens(tv, "supervisor")], [f.ana!])).json().id;
    expect((await claims(f.ana!, tv))!.roles).toEqual(["agent", "supervisor"]);
    expect((await claims(f.ana!, crm))!.roles).toEqual(["seller"]);
    expect(await claims(f.leo!, tv)).toBeNull();
    ok(await boss.req("PUT", `/admin/orgs/${f.acme}/members/${f.ana}/apps/${tv.id}`, { json: { roleIds: [tv.roles.agent] } }));

    const acc = (await boss.req("GET", `/admin/orgs/${f.acme}/members/${f.ana}/apps`)).json() as Record<string, unknown>[];
    expect(acc.find((a) => a.applicationId === tv.id)).toEqual({
      applicationId: tv.id,
      everyone: false,
      suspendedByApp: false,
      direct: true,
      roleIds: [tv.roles.agent],
      permissionIds: [],
      groups: [
        { id: com, name: "Comercial", roleIds: [tv.roles.supervisor] },
        { id: sup, name: "Suporte", roleIds: [tv.roles.agent] },
      ],
    });
    expect(acc.find((a) => a.applicationId === crm.id)).toMatchObject({ direct: false, roleIds: [], groups: [{ id: com }] });
    // "my organizations" of the person herself
    const mine = (await plain.req("GET", "/me/orgs")).json()[0].apps;
    expect(mine.map((a: { name: string; roles: string[]; open: boolean }) => [a.name, a.roles, a.open])).toEqual([
      ["crm", ["seller"], true],
      ["helpdesk", ["agent", "supervisor"], true],
    ]);

    ok(await join(boss, com, f.ana!, false));
    expect(await claims(f.ana!, crm)).toBeNull();
    ok(await boss.req("DELETE", `/admin/orgs/${f.acme}/groups/${sup}`));
    expect((await claims(f.ana!, tv))!.roles).toEqual(["agent"]); // the direct one stays
  });
  test("a group counts in the lists and the numbers like direct access", async () => {
    const list = async (q: string) =>
      (await boss.req("GET", `/admin/orgs/${f.acme}/members?${q}`))
        .json()
        .items.map((m: { name: string }) => m.name)
        .sort();
    expect(await list("attention=no_app")).toEqual(["admin", "ana", "boss", "leo"]);
    const g = (await make(boss, "Suporte", [opens(tv)], [f.ana!])).json().id; // no role: the person enters without one
    expect((await claims(f.ana!, tv))!.roles).toEqual([]);
    expect(await list(`appId=${tv.id}`)).toEqual(["ana"]);
    expect(await list(`groupId=${g}`)).toEqual(["ana"]);
    expect(await list("attention=no_app")).toEqual(["admin", "boss", "leo"]);
    expect((await boss.req("GET", `/admin/overview?orgId=${f.acme}`)).json().noApp).toBe(3);
    const unused = (await owner.req("GET", "/admin/users?usage=no_app&limit=200")).json().items.map((u: { name: string }) => u.name);
    expect(unused).toEqual(["leo"]);
    const ana = (await boss.req("GET", `/admin/orgs/${f.acme}/members?q=ana`)).json().items[0];
    expect(ana.groupIds).toEqual([g]);
    const of = async (m: string) => (await boss.req("GET", `/admin/orgs/${f.acme}/groups?memberId=${m}`)).json().length;
    expect([await of(f.ana!), await of(f.leo!)]).toEqual([1, 0]);
    expect((await boss.req("GET", `/admin/orgs/${f.acme}/groups`)).json()).toEqual([
      { id: g, name: "Suporte", members: 1, apps: [{ applicationId: tv.id, roleIds: [] }] },
    ]);
  });
  test("an application no longer released to the company leaves its groups", async () => {
    await make(boss, "Comercial", [opens(crm, "seller"), opens(tv, "agent")], [f.ana!]);
    ok(await owner.req("DELETE", `/admin/orgs/${f.acme}/apps/${crm.id}`));
    expect(await claims(f.ana!, crm)).toBeNull();
    expect((await boss.req("GET", `/admin/orgs/${f.acme}/groups`)).json()[0].apps).toEqual([opens(tv, "agent")]);
    ok(await owner.req("PUT", `/admin/orgs/${f.acme}/apps/${crm.id}`));
  });
});

describe("who manages them", () => {
  test("an ADMIN only with delegable roles, and never the access of an OWNER", async () => {
    ok(await make(admin, "A", [opens(tv, "supervisor")]), 403);
    ok(await make(admin, "A", [opens(tv, "agent")], [f.boss!]), 403);
    const a = await make(admin, "A", [opens(tv, "agent")], [f.ana!, f.admin!]);
    ok(a, 201);
    const id = a.json().id;
    const patch = (by: Client, gid: string, json: object) => by.req("PATCH", `/admin/orgs/${f.acme}/groups/${gid}`, { json });
    ok(await patch(admin, id, { apps: [opens(tv, "agent", "supervisor")] }), 403);
    ok(await patch(admin, id, { apps: [opens(tv, "agent"), opens(crm, "seller")] }));
    ok(await join(admin, id, f.boss!), 403);
    // the OWNER gives the group a role the ADMIN may not give: they can no longer put people in it, take it or delete it
    ok(await patch(boss, id, { apps: [opens(tv, "supervisor")] }));
    ok(await join(admin, id, f.leo!), 403);
    ok(await patch(admin, id, { apps: [] }), 403);
    ok(await admin.req("DELETE", `/admin/orgs/${f.acme}/groups/${id}`), 403);
    ok(await patch(admin, id, { name: "Renamed" })); // touches nobody's access
    // an OWNER in the group: changing it would change the OWNER's access
    const own = (await make(boss, "Com a dona", [opens(tv, "agent")], [f.boss!])).json().id;
    ok(await patch(admin, own, { apps: [opens(crm, "seller")] }), 403);
    ok(await admin.req("DELETE", `/admin/orgs/${f.acme}/groups/${own}`), 403);
  });
  test("a MEMBER reads them only; another company's people see nothing", async () => {
    const id = (await make(boss, "Suporte", [opens(tv, "agent")])).json().id;
    ok(await plain.req("GET", `/admin/orgs/${f.acme}/groups`));
    ok(await make(plain, "Meu", [opens(tv, "agent")]), 403);
    ok(await join(plain, id, f.ana!), 403);
    const foreign = await new Client(c.app).login("foreign@g.test", PASS);
    ok(await foreign.req("GET", `/admin/orgs/${f.acme}/groups`), 404);
    ok(await make(foreign, "X", []), 404);
    ok(await foreign.req("DELETE", `/admin/orgs/${f.other}/groups/${id}`), 404);
    ok(await join(boss, id, f.foreign!), 404); // not a member here
  });
  test("bounded, and only with the company's applications and their own roles", async () => {
    ok(await make(boss, "S", [opens(stranger, "x")]), 403); // not released
    ok(await make(boss, "S", [{ applicationId: tv.id, roleIds: [crm.roles.seller!] }]), 422);
    ok(await make(boss, "S", [opens(tv), opens(tv)]), 422);
    ok(await make(boss, "S", [], [f.foreign!]), 422);
    ok(await make(boss, "S".repeat(61), []), 400);
    ok(await make(boss, "S", []), 201);
    ok(await make(boss, "S", []), 409);
    ok(await make(owner, "S", [], [], f.other), 201); // another company may use the same name
  });
});

describe("the invitation carries groups", () => {
  const invite = (by: Client, email: string, groupIds: string[]) =>
    by.req("POST", `/admin/orgs/${f.acme}/invitations`, { json: { email, groupIds, delivery: "link" } });
  const accept = (token: string) => new Client(c.app).req("POST", "/invitations/accept", { json: { token, name: "New", password: PASS } });

  test("the person enters already in them; one deleted meanwhile is skipped", async () => {
    const a = (await make(boss, "A", [opens(tv, "agent")])).json().id;
    const b = (await make(boss, "B", [opens(crm, "seller")])).json().id;
    const r = await invite(boss, "new1@g.test", [a, b]);
    ok(r, 201);
    expect(r.json().groupIds).toEqual([a, b]);
    ok(await boss.req("DELETE", `/admin/orgs/${f.acme}/groups/${b}`));
    ok(await accept(r.json().token));
    const m = (await c.services.orgs.getMember(f.acme!, (await c.services.users.byEmail("new1@g.test"))!.id))!;
    expect((await claims(m.id, tv))!.roles).toEqual(["agent"]);
    expect(await claims(m.id, crm)).toBeNull();
  });
  test("the rules of who invites count when it is made, sent again and accepted", async () => {
    const strong = (await make(boss, "Forte", [opens(tv, "supervisor")])).json().id;
    const weak = (await make(boss, "Fraco", [opens(tv, "agent")])).json().id;
    ok(await invite(admin, "new2@g.test", [strong]), 403);
    ok(await invite(boss, "new2@g.test", [crypto.randomUUID()]), 422);
    const fromBoss = (await invite(boss, "new3@g.test", [strong])).json();
    const again = `/admin/orgs/${f.acme}/invitations/${fromBoss.id}/link`;
    ok(await admin.req("POST", again, { json: { delivery: "link" } }), 403);
    // the group gains a role its inviter may not give
    const r = (await invite(admin, "new2@g.test", [weak])).json();
    ok(await boss.req("PATCH", `/admin/orgs/${f.acme}/groups/${weak}`, { json: { apps: [opens(tv, "supervisor")] } }));
    ok(await accept(r.token), 410);
  });
});

describe("what applications see", () => {
  let token = "";
  const v1 = (method: string, url: string, json?: unknown) =>
    new Client(c.app).req(method, `/v1${url}`, { json, headers: { authorization: `Bearer ${token}` } });
  const member = () => `/orgs/${f.acme}/members/${f.anaUser}`;

  beforeAll(async () => {
    ok(await owner.req("PATCH", `/admin/apps/${tv.id}`, { json: { provisioning: true } }));
    ok(await owner.req("PUT", `/admin/orgs/${f.acme}/apps/${tv.id}/management`, { json: { managed: true } }));
    const form = { grant_type: "client_credentials", client_id: tv.clientId, client_secret: tv.clientSecret };
    token = (await new Client(c.app).req("POST", "/token", { form })).json().access_token;
  });

  test("someone from a group is there with their roles; the application adds its own and cannot take the group's", async () => {
    const g = (await make(boss, "Suporte", [opens(tv, "agent")], [f.ana!])).json().id;
    const list = (await v1("GET", `/orgs/${f.acme}/members`)).json();
    expect(list.items).toMatchObject([{ user_id: f.anaUser, roles: ["agent"], active: true }]);
    ok(await v1("PATCH", member(), { roles: ["supervisor"] }), 409);
    ok(await v1("DELETE", member()), 409);
    ok(await v1("PATCH", member(), { roles: ["agent"] })); // nothing new: nothing is written on the person
    expect(await c.services.db.appAccess.count()).toBe(0);
    const r = await v1("PATCH", member(), { roles: ["agent", "supervisor"] });
    ok(r);
    expect(r.json().roles).toEqual(["agent", "supervisor"]);
    ok(await join(boss, g, f.ana!, false));
    expect((await claims(f.ana!, tv))!.roles).toEqual(["supervisor"]); // the group's role went with the group
  });
  test("it stops the person for itself whatever the groups say; nothing is left behind when it lets them in again", async () => {
    const g = (await make(boss, "Suporte", [opens(tv, "agent"), opens(crm, "seller")], [f.ana!])).json().id;
    ok(await v1("PATCH", member(), { active: false }));
    expect(await claims(f.ana!, tv)).toBeNull();
    expect(await claims(f.ana!, crm)).not.toBeNull(); // only for itself
    const acc = (await boss.req("GET", `/admin/orgs/${f.acme}/members/${f.ana}/apps`)).json();
    expect(acc.find((a: { applicationId: string }) => a.applicationId === tv.id)).toMatchObject({ suspendedByApp: true, direct: false });
    ok(await v1("PATCH", member(), { active: true }));
    expect((await claims(f.ana!, tv))!.roles).toEqual(["agent"]);
    ok(await join(boss, g, f.ana!, false));
    expect(await claims(f.ana!, tv)).toBeNull();
  });
  test("a person the application made is not removed from the company while a group holds them", async () => {
    ok(await v1("POST", `/orgs/${f.acme}/members`, { email: "made@g.test", name: "Made", roles: ["agent"] }), 201);
    const u = (await c.services.users.byEmail("made@g.test"))!;
    const m = (await c.services.orgs.getMember(f.acme!, u.id))!;
    await make(boss, "Comercial", [opens(crm, "seller")], [m.id]);
    ok(await v1("DELETE", `/orgs/${f.acme}/members/${u.id}`), 204);
    expect(await c.services.orgs.getMember(f.acme!, u.id)).not.toBeNull();
    expect(await claims(m.id, crm)).not.toBeNull();
  });

  test("every change of a group tells the applications it touches, and only them", async () => {
    const { db } = c.services;
    await db.webhookEndpoint.create({ data: { applicationId: tv.id, url: "http://localhost:1/", secret: "x" } });
    const told = async (): Promise<unknown[]> => {
      const rows = await db.webhookDelivery.findMany({ orderBy: [{ type: "asc" }, { userId: "asc" }] });
      await db.webhookDelivery.deleteMany();
      return rows.map((r) => [r.type, r.userId]);
    };
    const ana = ["member.updated", f.anaUser];
    const g = (await make(boss, "Suporte", [opens(tv, "agent")], [f.ana!])).json().id;
    expect(await told()).toEqual([ana]);
    const patch = (apps: Apps) => boss.req("PATCH", `/admin/orgs/${f.acme}/groups/${g}`, { json: { apps } });
    ok(await patch([opens(tv, "supervisor")]));
    expect(await told()).toEqual([ana]);
    ok(await patch([opens(tv, "supervisor"), opens(crm, "seller")])); // nothing of helpdesk changed
    expect(await told()).toEqual([]);
    ok(await owner.req("PATCH", `/admin/roles/${tv.roles.supervisor}`, { json: { name: "chief" } }));
    expect(await told()).toEqual([ana]);
    ok(await owner.req("PATCH", `/admin/roles/${tv.roles.supervisor}`, { json: { name: "supervisor" } }));
    await told();
    ok(await boss.req("POST", `/admin/orgs/${f.acme}/members/${f.ana}/suspend`));
    expect(await told()).toEqual([ana]);
    ok(await boss.req("POST", `/admin/orgs/${f.acme}/members/${f.ana}/unsuspend`));
    await told();
    await c.services.webhooks.signedOut(f.anaUser!);
    expect(await told()).toEqual([["user.signed_out", f.anaUser]]);
    ok(await join(boss, g, f.ana!, false));
    expect(await told()).toEqual([ana]);
    ok(await join(boss, g, f.ana!));
    await told();
    ok(await boss.req("DELETE", `/admin/orgs/${f.acme}/groups/${g}`));
    expect(await told()).toEqual([ana]);

    // the account goes for good: the application hears it, though only a group gave the access
    await person("bye", f.acme);
    ok(await make(boss, "Suporte", [opens(tv)], [f.bye!]), 201);
    await told();
    ok(await owner.req("DELETE", `/admin/users/${f.byeUser}`));
    expect(await told()).toEqual([
      ["member.updated", f.byeUser],
      ["user.deleted", f.byeUser],
    ]);
    await db.webhookEndpoint.deleteMany();
  });
});
