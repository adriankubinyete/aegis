import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { Client, type Ctx, setup } from "./helpers";

// CONTROLLED: Aegis gives roles. INTEGRATED: Aegis only signs in, and an org may open the app to every member.
let c: Ctx, owner: Client;
let n = 0;
type Res = { statusCode: number; body: string };
const ok = (r: Res, code = 200) => expect(r.statusCode, r.body).toBe(code);
const EMPTY = { roles: [], permissions: [] };

const newApp = async (kind?: "CONTROLLED" | "INTEGRATED", extra: object = {}) => {
  const slug = `kind${++n}`;
  const r = await owner.req("POST", "/admin/apps", { json: { slug, name: slug, kind, redirectUris: ["http://localhost/cb"], ...extra } });
  ok(r, 201);
  return r.json() as { id: string; kind: string; clientId: string; clientSecret: string };
};
const newOrg = async (...apps: string[]) => {
  const slug = `kindorg${++n}`;
  const id = (await owner.req("POST", "/admin/orgs", { json: { slug, name: slug } })).json().id as string;
  for (const a of apps) ok(await owner.req("PUT", `/admin/orgs/${id}/apps/${a}`));
  return id;
};
const join = async (org: string) => {
  const u = await c.services.users.create({ email: `p${++n}@kind.test`, name: "P" });
  return { userId: u.id, id: (await c.services.orgs.addMember(org, u.id, "MEMBER")).id };
};
const claims = async (memberId: string, app: string) => c.services.authz.claimsFor(memberId, await c.services.apps.mustGet(app));
const everyone = (org: string, app: string, on: boolean) =>
  owner.req("PUT", `/admin/orgs/${org}/apps/${app}/everyone`, { json: { everyone: on } });
const setKind = (app: string, kind: string) => owner.req("PATCH", `/admin/apps/${app}`, { json: { kind } });
const give = (org: string, m: string, app: string, roleIds: string[] = []) =>
  owner.req("PUT", `/admin/orgs/${org}/members/${m}/apps/${app}`, { json: { roleIds } });
const newRole = async (app: string) =>
  (await owner.req("POST", `/admin/apps/${app}/roles`, { json: { name: "agent" } })).json().id as string;
const inGroup = async (orgId: string, orgMemberId: string, applicationId: string) => {
  const g = await c.services.db.orgGroup.create({ data: { orgId, name: `g${++n}`, apps: { create: { applicationId } } } });
  await c.services.db.orgGroupMember.create({ data: { groupId: g.id, orgId, orgMemberId } });
};
const direct = (orgMemberId: string, applicationId: string) => c.services.db.appAccess.count({ where: { orgMemberId, applicationId } });

beforeAll(async () => {
  c = await setup();
  owner = await new Client(c.app).login("owner@example.com", "owner-password-123");
});
afterAll(async () => {
  await c.app.close();
});

describe("who enters", () => {
  test("an application is CONTROLLED unless it says otherwise; an unknown kind is refused", async () => {
    expect((await newApp()).kind).toBe("CONTROLLED");
    expect((await newApp("INTEGRATED")).kind).toBe("INTEGRATED");
    ok(await setKind((await newApp()).id, "OTHER"), 400);
  });

  test("the three ways into an integrated app, always with an empty token", async () => {
    const app = (await newApp("INTEGRATED")).id;
    const org = await newOrg(app);
    const [a, b, plain] = [await join(org), await join(org), await join(org)];
    ok(await give(org, a.id, app, [await newRole(app)]));
    await inGroup(org, b.id, app);
    expect(await claims(a.id, app)).toEqual(EMPTY);
    expect(await claims(b.id, app)).toEqual(EMPTY);
    expect(await claims(plain.id, app)).toBeNull();

    ok(await everyone(org, app, true));
    expect(await claims(plain.id, app)).toEqual(EMPTY);
    expect(await claims((await join(org)).id, app)).toEqual(EMPTY); // who joins later too
    // every list agrees
    expect((await owner.req("GET", `/admin/orgs/${org}/apps`)).json()).toMatchObject([{ id: app, kind: "INTEGRATED", everyone: true }]);
    expect((await owner.req("GET", `/admin/orgs/${org}/members/${plain.id}/apps`)).json()).toEqual([
      { applicationId: app, everyone: true, direct: false, roleIds: [], permissionIds: [], groups: [], suspendedByApp: false },
    ]);
    expect((await owner.req("GET", `/admin/orgs/${org}/members?appId=${app}`)).json().total).toBe(4);
    expect(await c.services.authz.appsOf([plain.id])).toMatchObject([{ id: app, roles: [], open: true }]);
  });

  test("open in one organization says nothing about another", async () => {
    const app = (await newApp("INTEGRATED")).id;
    const [open, closed] = [await newOrg(app), await newOrg(app)];
    const m = await join(closed);
    ok(await everyone(open, app, true));
    expect(await claims(m.id, app)).toBeNull();
    expect(await c.services.authz.appsOf([m.id])).toEqual([]);
  });

  test("one person cannot be taken out while everyone enters", async () => {
    const app = (await newApp("INTEGRATED")).id;
    const org = await newOrg(app);
    const m = await join(org);
    ok(await give(org, m.id, app));
    ok(await everyone(org, app, true));
    ok(await owner.req("DELETE", `/admin/orgs/${org}/members/${m.id}/apps/${app}`), 409);
    expect(await direct(m.id, app)).toBe(1);
    ok(await everyone(org, app, false));
    ok(await owner.req("DELETE", `/admin/orgs/${org}/members/${m.id}/apps/${app}`));
    expect(await claims(m.id, app)).toBeNull();
  });

  test("who may open it: not the org's own member, not for an app the org does not have, not a controlled one", async () => {
    const [app, controlled] = [(await newApp("INTEGRATED")).id, (await newApp()).id];
    const org = await newOrg(controlled);
    ok(await everyone(org, app, true), 404);
    ok(await everyone(org, controlled, true), 409);
    ok(await owner.req("PUT", `/admin/orgs/${org}/apps/${app}`));
    const m = await join(org);
    await c.services.credentials.setPassword(m.userId, "a-good-password-1");
    const email = (await c.services.users.byId(m.userId))!.email;
    const member = await new Client(c.app).login(email, "a-good-password-1");
    ok(await member.req("PUT", `/admin/orgs/${org}/apps/${app}/everyone`, { json: { everyone: true } }), 403);
    expect(await claims(m.id, app)).toBeNull();
  });
});

describe("switching puts nobody out", () => {
  test("from everyone to chosen: each one keeps it directly; who has it from a group does not get it twice", async () => {
    const app = (await newApp("INTEGRATED")).id;
    const org = await newOrg(app);
    const [plain, grouped] = [await join(org), await join(org)];
    await inGroup(org, grouped.id, app);
    ok(await everyone(org, app, true));
    ok(await everyone(org, app, false));
    ok(await everyone(org, app, false)); // again: nothing to do
    expect(await claims(plain.id, app)).toEqual(EMPTY);
    expect(await claims(grouped.id, app)).toEqual(EMPTY);
    expect([await direct(plain.id, app), await direct(grouped.id, app)]).toEqual([1, 0]);
    expect(await claims((await join(org)).id, app)).toBeNull();
  });

  test("back to CONTROLLED closes it in every organization, and only for this app", async () => {
    const [app, other] = [(await newApp("INTEGRATED")).id, (await newApp("INTEGRATED")).id];
    const orgs = [await newOrg(app, other), await newOrg(app)];
    const members = [await join(orgs[0]!), await join(orgs[1]!)];
    for (const o of orgs) ok(await everyone(o, app, true));
    ok(await everyone(orgs[0]!, other, true));
    ok(await setKind(app, "CONTROLLED"));
    for (const m of members) expect([await claims(m.id, app), await direct(m.id, app)]).toEqual([EMPTY, 1]);
    expect(await c.services.db.orgApplication.count({ where: { applicationId: app, everyone: true } })).toBe(0);
    expect(await direct(members[0]!.id, other)).toBe(0);
  });

  test("CONTROLLED to INTEGRATED and back: the roles wait", async () => {
    const app = (await newApp()).id;
    const org = await newOrg(app);
    const m = await join(org);
    ok(await give(org, m.id, app, [await newRole(app)]));
    ok(await setKind(app, "INTEGRATED"));
    expect(await claims(m.id, app)).toEqual(EMPTY);
    ok(await setKind(app, "CONTROLLED"));
    expect(await claims(m.id, app)).toEqual({ roles: ["agent"], permissions: [] });
  });
});

describe("an application that manages the organization", () => {
  test("managing and everyone exclude each other, both ways", async () => {
    const app = (await newApp("INTEGRATED", { confidential: true })).id;
    ok(await owner.req("PATCH", `/admin/apps/${app}`, { json: { provisioning: true } }));
    const org = await newOrg(app);
    const manage = (managed: boolean) => owner.req("PUT", `/admin/orgs/${org}/apps/${app}/management`, { json: { managed } });
    ok(await everyone(org, app, true));
    ok(await manage(true), 409);
    ok(await everyone(org, app, false));
    ok(await manage(true));
    ok(await everyone(org, app, true), 409);
  });

  test("removing a person it made keeps the membership another open app uses", async () => {
    const [mine, open] = [await newApp("CONTROLLED", { confidential: true }), (await newApp("INTEGRATED")).id];
    ok(await owner.req("PATCH", `/admin/apps/${mine.id}`, { json: { provisioning: true } }));
    const org = await newOrg(mine.id, open);
    ok(await owner.req("PUT", `/admin/orgs/${org}/apps/${mine.id}/management`, { json: { managed: true } }));
    ok(await everyone(org, open, true));
    const app = await c.services.apps.mustGet(mine.id);
    const made = await c.services.provisioning.addMember(app, org, { email: "made@kind.test", name: "M", roles: [] });
    if (made.status !== "created") throw new Error(made.status);
    expect((await c.services.provisioning.removeMember(app, org, made.member.user_id)).leftOrg).toBe(false);
    expect(await claims(made.memberId, open)).toEqual(EMPTY);
    expect(await claims(made.memberId, mine.id)).toBeNull();
  });
});

test("webhooks: opening, joining, leaving and a new kind are told, once per person", async () => {
  const app = (await newApp("INTEGRATED")).id;
  const org = await newOrg(app);
  const first = await join(org);
  await c.services.db.webhookEndpoint.create({ data: { applicationId: app, url: "https://hook.test/", secret: "unused" } });
  const queued = async () => {
    const rows = await c.services.db.webhookDelivery.findMany({ where: { applicationId: app } });
    await c.services.db.webhookDelivery.deleteMany({ where: { applicationId: app } });
    return rows.map((r) => `${r.type} ${r.userId}`).sort();
  };
  ok(await everyone(org, app, true));
  expect(await queued()).toEqual([`member.updated ${first.userId}`]);
  const second = await join(org);
  expect(await queued()).toEqual([`member.updated ${second.userId}`]);
  await c.services.db.orgMember.delete({ where: { id: second.id } });
  expect(await queued()).toEqual([`member.updated ${second.userId}`]);
  ok(await setKind(app, "CONTROLLED"));
  expect(await queued()).toEqual([`member.updated ${first.userId}`]);
});
