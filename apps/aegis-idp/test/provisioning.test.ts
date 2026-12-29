import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { fakeMailer } from "../src/common/mailer";
import { Client, type Ctx, setup } from "./helpers";

// An application's own server manages organizations and members through /v1. What it must never reach is the point here:
// other apps, orgs nobody handed to it, accounts it did not make.
let c: Ctx, owner: Client;
const mail = fakeMailer();
const OWNER = ["owner@example.com", "owner-password-123"] as const;
const PASS = "a-good-password-1";
type App = { id: string; clientId: string; clientSecret: string; token: string };
type Res = { statusCode: number; body: string; json(): any };
const ok = (r: { statusCode: number; body: string }, code = 200) => expect(r.statusCode, r.body).toBe(code);
let tv: App, other: App;
let acme: string;

const grant = (a: { clientId: string; clientSecret?: string }) =>
  new Client(c.app).req("POST", "/token", {
    form: { grant_type: "client_credentials", client_id: a.clientId, ...(a.clientSecret ? { client_secret: a.clientSecret } : {}) },
  });
const makeApp = async (slug: string, roles: string[], on = true): Promise<App> => {
  const a = (
    await owner.req("POST", "/admin/apps", { json: { slug, name: slug, confidential: true, redirectUris: ["http://localhost/cb"] } })
  ).json();
  for (const name of roles) ok(await owner.req("POST", `/admin/apps/${a.id}/roles`, { json: { name } }), 201);
  if (!on) return { ...a, token: "" };
  ok(await owner.req("PATCH", `/admin/apps/${a.id}`, { json: { provisioning: true } }));
  return { ...a, token: (await grant(a)).json().access_token };
};
const v1 = (a: App, method: string, url: string, json?: unknown, headers: Record<string, string> = {}): Promise<Res> =>
  new Client(c.app).req(method, `/v1${url}`, { ...(json ? { json } : {}), headers: { authorization: `Bearer ${a.token}`, ...headers } });
const add = (a: App, org: string, email: string, extra: object = {}) =>
  v1(a, "POST", `/orgs/${org}/members`, { email, name: "Someone", roles: ["agent"], delivery: "link", ...extra });
const newOrg = async (a: App, ref: string) => {
  const r = await v1(a, "POST", "/orgs", { name: `Org ${ref}`, external_ref: ref });
  ok(r, 201);
  return r.json().id as string;
};
const tokenOf = (link: string) => link.split("#")[1]!;
const activate = async (link: string, password = PASS) =>
  ok(await new Client(c.app).req("POST", "/password/redeem", { json: { token: tokenOf(link), password } }));
const person = async (email: string) => {
  const u = await c.services.users.create({ email, name: email });
  await c.services.credentials.setPassword(u.id, PASS);
  return u.id;
};
const claims = async (a: App, org: string, userId: string) => {
  const m = await c.services.orgs.getMember(org, userId);
  return m && c.services.authz.claimsFor(m.id, (await c.services.apps.getById(a.id))!);
};

beforeAll(async () => {
  c = await setup({}, undefined, { mailer: mail.mailer });
  owner = await new Client(c.app).login(...OWNER);
  tv = await makeApp("helpdesk", ["admin", "supervisor", "agent"]);
  other = await makeApp("otherapp", ["agent", "boss"]);
  acme = await newOrg(tv, "acme");
});
afterAll(async () => {
  await c.app.close();
});

describe("the credential", () => {
  test("only a confidential app that staff switched on gets a token", async () => {
    const off = await makeApp("offapp", [], false);
    expect((await grant(off)).json().error).toBe("unauthorized_client");
    expect((await grant({ clientId: tv.clientId, clientSecret: "wrong" })).json().error).toBe("invalid_client");
    const pub = (
      await owner.req("POST", "/admin/apps", { json: { slug: "pubapp", name: "Pub", redirectUris: ["http://localhost/cb"] } })
    ).json();
    ok(await owner.req("PATCH", `/admin/apps/${pub.id}`, { json: { provisioning: true } }), 409);
    expect((await grant(pub)).json().error).toBe("unauthorized_client");
    const t = (await grant(tv)).json();
    expect(t).toMatchObject({ token_type: "Bearer", scope: "provisioning" });
    expect(t.refresh_token).toBeUndefined();
  });
  test("a token works only where it belongs", async () => {
    ok(await new Client(c.app).req("GET", "/v1/orgs"), 401);
    ok(await v1({ ...tv, token: "nonsense" }, "GET", "/orgs"), 401);
    const info = await new Client(c.app).req("GET", "/userinfo", { headers: { authorization: `Bearer ${tv.token}` } });
    ok(info, 401);
    ok(await new Client(c.app).req("GET", "/admin/orgs", { headers: { authorization: `Bearer ${tv.token}` } }), 401);
    // a person's access token is not the application's
    const { SignJWT } = await import("jose");
    const forged = await new SignJWT({ scope: "provisioning", client_id: tv.clientId })
      .setProtectedHeader({ alg: "HS256", typ: "at+jwt" })
      .sign(new TextEncoder().encode("x".repeat(32)));
    ok(await v1({ ...tv, token: forged }, "GET", "/orgs"), 401);
    ok(await owner.req("GET", "/v1/orgs"), 401); // a console session is not one either
  });
  test("suspended or switched off: the token already out stops at once", async () => {
    const a = await makeApp("hotprov", []);
    ok(await v1(a, "GET", "/orgs"));
    ok(await owner.req("PATCH", `/admin/apps/${a.id}`, { json: { provisioning: false } }));
    ok(await v1(a, "GET", "/orgs"), 401);
    ok(await owner.req("PATCH", `/admin/apps/${a.id}`, { json: { provisioning: true } }));
    ok(await v1(a, "GET", "/orgs"));
    ok(await owner.req("POST", `/admin/apps/${a.id}/suspend`));
    ok(await v1(a, "GET", "/orgs"), 401);
  });
});

describe("the boundary", () => {
  test("only its own organizations exist for it", async () => {
    const foreign = await newOrg(other, "foreign");
    const staffOrg = (await owner.req("POST", "/admin/orgs", { json: { slug: "stafforg", name: "Staff Org" } })).json().id;
    ok(await owner.req("PUT", `/admin/orgs/${staffOrg}/apps/${tv.id}`)); // may use it, may not manage it
    for (const id of [foreign, staffOrg, crypto.randomUUID()]) {
      ok(await v1(tv, "GET", `/orgs/${id}`), 404);
      ok(await v1(tv, "PATCH", `/orgs/${id}`, { active: false }), 404);
      ok(await v1(tv, "GET", `/orgs/${id}/members`), 404);
      ok(await add(tv, id, "x@x.test"), 404);
    }
    const ids = (await v1(tv, "GET", "/orgs?limit=200")).json().items.map((o: { id: string }) => o.id);
    expect(ids).toContain(acme);
    expect(ids).not.toContain(foreign);
    // handed over, and taken back
    ok(await owner.req("PUT", `/admin/orgs/${staffOrg}/apps/${tv.id}/management`, { json: { managed: true } }));
    ok(await v1(tv, "GET", `/orgs/${staffOrg}`));
    ok(await v1(tv, "PATCH", `/orgs/${staffOrg}`, { name: "Renamed" }), 403); // it did not create this one
    ok(await owner.req("PUT", `/admin/orgs/${staffOrg}/apps/${tv.id}/management`, { json: { managed: false } }));
    ok(await v1(tv, "GET", `/orgs/${staffOrg}`), 404);
  });
  test("only its own roles", async () => {
    ok(await add(tv, acme, "r@x.test", { roles: ["boss"] }), 422); // another app's
    expect(await c.services.users.byEmail("r@x.test")).toBeNull();
    expect((await v1(tv, "GET", "/roles")).json().items.map((r: { name: string }) => r.name)).toEqual(["admin", "agent", "supervisor"]);
  });
  test("a client org's owner cannot hand an org over", async () => {
    const uid = await person("boss@bound.test");
    await c.services.orgs.addMember(acme, uid, "OWNER");
    const boss = await new Client(c.app).login("boss@bound.test", PASS);
    ok(await boss.req("PUT", `/admin/orgs/${acme}/apps/${tv.id}/management`, { json: { managed: false } }), 403);
  });
});

describe("organizations", () => {
  test("the same external_ref never makes two, even at the same time", async () => {
    const rs = await Promise.all([1, 2, 3, 4].map(() => v1(tv, "POST", "/orgs", { name: "Twice", external_ref: "twice" })));
    expect(new Set(rs.map((r) => r.json().id)).size).toBe(1);
    expect(rs.map((r) => r.statusCode).sort()).toEqual([200, 200, 200, 201]);
    expect(rs[0]!.json()).toMatchObject({ name: "Twice", external_ref: "twice", active: true, blocked: false });
    // another app's ref space is its own
    ok(await v1(other, "POST", "/orgs", { name: "Twice", external_ref: "twice" }), 201);
    ok(await v1(tv, "POST", "/orgs", { name: "Slug", slug: "acme-dup", external_ref: "s1" }), 201);
    ok(await v1(tv, "POST", "/orgs", { name: "Slug", slug: "acme-dup", external_ref: "s2" }), 409);
  });
  test("closing an org for one app leaves the others working", async () => {
    const org = await newOrg(tv, "closing");
    const uid = await person("close@x.test");
    const m = await c.services.orgs.addMember(org, uid, "MEMBER");
    ok(await add(tv, org, "close@x.test"));
    ok(await owner.req("PUT", `/admin/orgs/${org}/apps/${other.id}`));
    const role = await c.services.db.role.findFirstOrThrow({ where: { applicationId: other.id, name: "agent" } });
    ok(await owner.req("PUT", `/admin/orgs/${org}/members/${m.id}/apps/${other.id}`, { json: { roleIds: [role.id] } }));
    ok(await v1(tv, "PATCH", `/orgs/${org}`, { active: false }));
    expect(await claims(tv, org, uid)).toBeNull();
    expect(await claims(other, org, uid)).not.toBeNull();
    ok(await v1(tv, "PATCH", `/orgs/${org}`, { active: true }));
    expect(await claims(tv, org, uid)).not.toBeNull();
  });
});

describe("members", () => {
  test("a new person: an account waiting for activation, then a member with the roles", async () => {
    const r = await add(tv, acme, "Joao@acme.test", { name: "João" });
    ok(r, 201);
    expect(r.json()).toMatchObject({ status: "created", emailed: false, invitation_id: null });
    const { user_id, link } = r.json();
    await activate(link);
    expect((await claims(tv, acme, user_id))!.roles).toEqual(["agent"]);
    expect((await c.services.orgs.getMember(acme, user_id))!.orgRole).toBe("MEMBER"); // no power in the Aegis console
    expect((await c.services.users.mustGet(user_id)).emailVerifiedAt).toBeNull();
    const list = (await v1(tv, "GET", `/orgs/${acme}/members?q=joao`)).json();
    expect(list.items[0]).toMatchObject({
      user_id,
      email: "joao@acme.test",
      name: "João",
      roles: ["agent"],
      active: true,
      activated: true,
    });
  });
  test("emailed: the application never sees the link", async () => {
    const r = (await add(tv, acme, "mail@acme.test", { delivery: "email" })).json();
    expect(r).toMatchObject({ status: "created", emailed: true, link: null });
    expect(mail.sent.at(-1)!.to).toBe("mail@acme.test");
  });
  test("sent twice, or at the same time: one person, and nothing changes", async () => {
    const rs = await Promise.all([1, 2, 3, 4].map(() => add(tv, acme, "race@acme.test")));
    expect(rs.map((r) => r.json().status).sort()).toEqual(["created", "member", "member", "member"]);
    const again = await add(tv, acme, "race@acme.test", { roles: ["admin"] });
    ok(again);
    expect(again.json()).toMatchObject({ status: "member", link: null, roles: ["agent"] });
  });
  test("someone with an account elsewhere is invited: no id, no membership, no password link", async () => {
    const uid = await person("maria@else.test");
    const r = await add(tv, acme, "maria@else.test", { roles: ["supervisor"] });
    ok(r, 202);
    const b = r.json();
    expect(b).toMatchObject({ status: "invited", user_id: null });
    expect(b.link).toContain(`/invite?app=${tv.clientId}#`);
    expect(await c.services.orgs.getMember(acme, uid)).toBeNull();
    ok(await v1(tv, "POST", `/orgs/${acme}/members/${uid}/link`, { delivery: "link" }), 404);
    // twice: the same invitation, and no second mail
    const n = mail.sent.length;
    expect((await add(tv, acme, "maria@else.test", { delivery: "email" })).json()).toMatchObject({
      status: "invited",
      invitation_id: b.invitation_id,
      link: null,
    });
    expect(mail.sent.length).toBe(n);
    const maria = await new Client(c.app).login("maria@else.test", PASS);
    ok(await maria.req("POST", "/invitations/accept", { json: { token: tokenOf(b.link) } }));
    expect((await claims(tv, acme, uid))!.roles).toEqual(["supervisor"]);
  });
  test("already in the company through another app: access at once", async () => {
    const uid = await person("in@acme.test");
    await c.services.orgs.addMember(acme, uid, "MEMBER");
    const r = await add(tv, acme, "in@acme.test");
    ok(r);
    expect(r.json()).toMatchObject({ status: "member", user_id: uid });
    expect((await claims(tv, acme, uid))!.roles).toEqual(["agent"]);
  });
  test("roles and access change; the person in another app is untouched", async () => {
    const { user_id } = (await add(tv, acme, "change@acme.test")).json();
    const url = `/orgs/${acme}/members/${user_id}`;
    expect((await v1(tv, "PATCH", url, { roles: ["admin", "agent"] })).json().roles).toEqual(["admin", "agent"]);
    ok(await v1(tv, "PATCH", url, { roles: ["boss"] }), 422);
    ok(await v1(tv, "PATCH", url, {}), 400);
    expect((await v1(tv, "PATCH", url, { active: false })).json().active).toBe(false);
    expect(await claims(tv, acme, user_id)).toBeNull();
    expect((await v1(tv, "PATCH", url, { active: true })).json()).toMatchObject({ active: true, roles: ["admin", "agent"] });
    ok(await v1(other, "PATCH", url, { active: false }), 404);
  });
  test("suspending or removing ends this app's sign-ins of that person in that org, and nothing else", async () => {
    const { user_id } = (await add(tv, acme, "sess@acme.test")).json();
    const family = (applicationId: string, orgId: string) =>
      c.services.db.refreshFamily.create({
        data: { userId: user_id, orgId, applicationId, sid: crypto.randomUUID(), scope: "openid", amr: ["pwd"], authTime: new Date() },
      });
    const mine = await family(tv.id, acme),
      theirs = await family(other.id, acme);
    ok(await v1(tv, "PATCH", `/orgs/${acme}/members/${user_id}`, { active: false }));
    const revoked = async (id: string) => (await c.services.db.refreshFamily.findUniqueOrThrow({ where: { id } })).revokedAt !== null;
    expect([await revoked(mine.id), await revoked(theirs.id)]).toEqual([true, false]);
  });
  test("removing: the account stays; the membership goes only if this app made it and no other app is in use", async () => {
    const a = (await add(tv, acme, "gone@acme.test")).json().user_id;
    ok(await v1(tv, "DELETE", `/orgs/${acme}/members/${a}`), 204);
    expect(await c.services.orgs.getMember(acme, a)).toBeNull();
    expect(await c.services.users.byId(a)).not.toBeNull();
    ok(await v1(tv, "DELETE", `/orgs/${acme}/members/${a}`), 404);

    const b = (await add(tv, acme, "stays@acme.test")).json().user_id;
    ok(await owner.req("PUT", `/admin/orgs/${acme}/apps/${other.id}`));
    const m = (await c.services.orgs.getMember(acme, b))!;
    const role = await c.services.db.role.findFirstOrThrow({ where: { applicationId: other.id, name: "agent" } });
    ok(await owner.req("PUT", `/admin/orgs/${acme}/members/${m.id}/apps/${other.id}`, { json: { roleIds: [role.id] } }));
    ok(await v1(tv, "DELETE", `/orgs/${acme}/members/${b}`), 204);
    expect(await claims(tv, acme, b)).toBeNull();
    expect(await claims(other, acme, b)).not.toBeNull();

    const d = await person("owner@acme.test");
    await c.services.orgs.addMember(acme, d, "OWNER");
    ok(await add(tv, acme, "owner@acme.test"));
    ok(await v1(tv, "DELETE", `/orgs/${acme}/members/${d}`), 204);
    expect(await c.services.orgs.getMember(acme, d)).not.toBeNull();
  });
});

describe("links", () => {
  test("a new activation link only for an account it made, that nobody activated, and that is in no one else's org", async () => {
    const a = (await add(tv, acme, "link@acme.test")).json();
    const again = await v1(tv, "POST", `/orgs/${acme}/members/${a.user_id}/link`, { delivery: "link" });
    ok(again);
    await activate(again.json().link);
    ok(await v1(tv, "POST", `/orgs/${acme}/members/${a.user_id}/link`, { delivery: "link" }), 409); // active now

    const staffMade = await c.services.users.create({ email: "staffmade@acme.test", name: "S" });
    await c.services.orgs.addMember(acme, staffMade.id, "MEMBER");
    ok(await add(tv, acme, "staffmade@acme.test"));
    ok(await v1(tv, "POST", `/orgs/${acme}/members/${staffMade.id}/link`, { delivery: "link" }), 409);

    // staff put the waiting account in another company: the app may no longer open it
    const b = (await add(tv, acme, "spread@acme.test")).json();
    const org2 = (await owner.req("POST", "/admin/orgs", { json: { slug: "spreadorg", name: "Spread" } })).json().id;
    ok(await owner.req("POST", `/admin/orgs/${org2}/members`, { json: { userId: b.user_id, orgRole: "OWNER" } }), 201);
    ok(await v1(tv, "POST", `/orgs/${acme}/members/${b.user_id}/link`, { delivery: "link" }), 409);
    ok(await new Client(c.app).req("POST", "/password/redeem", { json: { token: tokenOf(b.link), password: PASS } }), 410); // nor with the old one
  });
  test("invitations: send again, cancel; only its own; they die with the app's powers", async () => {
    await person("inv@else.test");
    const i = (await add(tv, acme, "inv@else.test")).json();
    const url = `/orgs/${acme}/invitations/${i.invitation_id}`;
    const second = await v1(tv, "POST", `${url}/link`, { delivery: "link" });
    ok(second);
    ok(await v1(other, "POST", `${url}/link`, { delivery: "link" }), 404);
    const byStaff = (
      await owner.req("POST", `/admin/orgs/${acme}/invitations`, { json: { email: "st@else.test", delivery: "link" } })
    ).json();
    ok(await v1(tv, "DELETE", `/orgs/${acme}/invitations/${byStaff.id}`), 404);
    const preview = () => new Client(c.app).req("POST", "/invitations/preview", { json: { token: tokenOf(second.json().link) } });
    expect((await preview()).json().fromApp).toBe(true); // the invite page sends the person back to the app
    ok(await owner.req("PUT", `/admin/orgs/${acme}/apps/${tv.id}/management`, { json: { managed: false } }));
    ok(await preview(), 410);
    ok(await owner.req("PUT", `/admin/orgs/${acme}/apps/${tv.id}/management`, { json: { managed: true } }));
    ok(await v1(tv, "DELETE", url), 204);
    ok(await preview(), 410);
  });
});

describe("audit and input", () => {
  test("the event names the application and the person it acted for", async () => {
    const maria = (await add(tv, acme, "asks@acme.test")).json().user_id;
    const h = { "aegis-on-behalf-of": maria };
    const r = await v1(tv, "POST", `/orgs/${acme}/members`, { email: "for@acme.test", name: "F", roles: ["agent"], delivery: "link" }, h);
    ok(r, 201);
    const items = (await owner.req("GET", `/admin/apps/${tv.id}/audit?action=user.create&limit=200`)).json().items;
    const e = items.find((x: { targetId: string }) => x.targetId === r.json().user_id);
    expect(e).toMatchObject({ actorEmail: "asks@acme.test", actorAppId: tv.id, actorAppName: "helpdesk" });
    const stranger = await person("stranger@x.test");
    for (const bad of [stranger, "not-an-id", crypto.randomUUID()])
      ok(await v1(tv, "PATCH", `/orgs/${acme}`, { name: "Acme" }, { "aegis-on-behalf-of": bad }), 422);
    const own = await v1(tv, "PATCH", `/orgs/${acme}`, { name: "Acme 2" });
    ok(own);
    const last = (await owner.req("GET", `/admin/audit?orgId=${acme}&action=org.update`)).json().items[0];
    expect(last).toMatchObject({ actorId: null, actorAppId: tv.id });
    expect(JSON.stringify(items)).not.toContain("#aegis");
  });
  test("bounded input", async () => {
    ok(await v1(tv, "POST", "/orgs", { name: "x".repeat(121), external_ref: "big" }), 400);
    ok(await v1(tv, "POST", "/orgs", { name: "x", external_ref: "y".repeat(201) }), 400);
    ok(await add(tv, acme, "not-an-email"), 400);
    ok(await add(tv, acme, "a@b.test", { roles: Array.from({ length: 51 }, (_, i) => `r${i}`) }), 400);
    ok(await v1(tv, "GET", "/orgs?limit=1000"), 400);
    ok(await v1(tv, "GET", "/orgs/not-an-id"), 400);
  });
  test("the rate limit counts per application", async () => {
    const left = (r: Res) => Number((r as unknown as { headers: Record<string, string> }).headers["x-ratelimit-remaining"]);
    const one = await makeApp("ratea", []),
      two = await makeApp("rateb", []);
    expect(left(await v1(one, "GET", "/roles"))).toBe(599);
    expect(left(await v1(two, "GET", "/roles"))).toBe(599); // same address, its own count
    expect(left(await v1(one, "GET", "/roles"))).toBe(598);
  });
  test("pages", async () => {
    const p = (await v1(tv, "GET", `/orgs/${acme}/members?limit=2`)).json();
    expect(p.items).toHaveLength(2);
    const q = (await v1(tv, "GET", `/orgs/${acme}/members?limit=2&cursor=${p.next_cursor}`)).json();
    expect(q.items[0].user_id).not.toBe(p.items[1].user_id);
    expect(q.total).toBe(p.total);
  });
});

test("the members of /v1 come with their picture", async () => {
  const org = await newOrg(tv, "pictures");
  const { user_id } = (await add(tv, org, "pic@v1.test")).json();
  const listed = async () => (await v1(tv, "GET", `/orgs/${org}/members`)).json().items[0].picture;
  expect(await listed()).toBeNull();
  await c.services.users.setAvatar(user_id, { type: "image/png", data: new Uint8Array([1]) });
  expect(await listed()).toBe(`https://auth.test/pictures/${await c.services.users.pictureKey(user_id)}`);
});

describe("roles are optional", () => {
  const setKind = (a: App, kind: string) => owner.req("PATCH", `/admin/apps/${a.id}`, { json: { kind } });
  const NONE = { roles: [], permissions: [] };
  const accept = async (email: string, link: string) => {
    const who = await new Client(c.app).login(email, PASS);
    ok(await who.req("POST", "/invitations/accept", { json: { token: tokenOf(link) } }));
  };

  test("a controlled app: access without a role, and [] takes the roles but not the access", async () => {
    const org = await newOrg(tv, "noroles");
    const a = await add(tv, org, "none@opt.test", { roles: undefined });
    ok(a, 201);
    expect(await claims(tv, org, a.json().user_id)).toEqual(NONE);
    const b = (await add(tv, org, "some@opt.test")).json().user_id;
    ok(await v1(tv, "PATCH", `/orgs/${org}/members/${b}`, { roles: [] }));
    expect(await claims(tv, org, b)).toEqual(NONE);
    const uid = await person("invited@opt.test");
    const inv = await add(tv, org, "invited@opt.test", { roles: [] });
    ok(inv, 202);
    await accept("invited@opt.test", inv.json().link);
    expect(await claims(tv, org, uid)).toEqual(NONE);
  });

  test("an integrated app: the three ways in need no role, and what it sends is ignored", async () => {
    const app = await makeApp("intapp", []);
    ok(await setKind(app, "INTEGRATED"));
    const org = await newOrg(app, "int");
    await c.services.db.webhookEndpoint.create({ data: { applicationId: app.id, url: "https://hook.test/", secret: "unused" } });
    const created = await add(app, org, "new@int.test", { roles: undefined });
    ok(created, 201);
    const uid = created.json().user_id;
    expect(await claims(app, org, uid)).toEqual(NONE);
    const told = await c.services.db.webhookDelivery.findMany({ where: { applicationId: app.id, userId: uid } });
    expect(told.map((d) => d.type)).toContain("member.updated");

    const invited = await person("has@int.test");
    const inv = await add(app, org, "has@int.test", { roles: ["unknown"] }); // it still sends roles: not an error
    ok(inv, 202);
    await accept("has@int.test", inv.json().link);
    expect(await claims(app, org, invited)).toEqual(NONE);

    const inside = await person("inside@int.test");
    await c.services.orgs.addMember(org, inside, "MEMBER");
    expect(await claims(app, org, inside)).toBeNull();
    ok(await add(app, org, "inside@int.test", { roles: undefined }));
    expect(await claims(app, org, inside)).toEqual(NONE);
  });

  test("switched to integrated, the stored roles hide and wait, whatever the app sends", async () => {
    const app = await makeApp("switchapp", ["agent", "lead"]);
    const org = await newOrg(app, "switch");
    const { user_id } = (await add(app, org, "both@int.test")).json();
    const m = (await c.services.orgs.getMember(org, user_id))!;
    const lead = await c.services.db.role.findFirstOrThrow({ where: { applicationId: app.id, name: "lead" } });
    const g = await c.services.db.orgGroup.create({ data: { orgId: org, name: "g", apps: { create: { applicationId: app.id } } } });
    await c.services.db.orgGroupRole.create({ data: { groupId: g.id, applicationId: app.id, roleId: lead.id } });
    await c.services.db.orgGroupMember.create({ data: { groupId: g.id, orgId: org, orgMemberId: m.id } });
    const url = `/orgs/${org}/members`;
    const listed = async () => (await v1(app, "GET", url)).json().items[0].roles;
    expect(await listed()).toEqual(["agent", "lead"]);
    ok(await v1(app, "PATCH", `${url}/${user_id}`, { roles: [] }), 409); // the group gives one of them

    ok(await setKind(app, "INTEGRATED"));
    expect(await listed()).toEqual([]);
    expect((await v1(app, "GET", "/roles")).json().items).toEqual([]);
    ok(await v1(app, "PATCH", `${url}/${user_id}`, { roles: [] }));
    expect(await claims(app, org, user_id)).toEqual(NONE);

    ok(await setKind(app, "CONTROLLED"));
    expect(await listed()).toEqual(["agent", "lead"]);
  });
});
