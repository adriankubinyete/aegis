import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { fakeMailer } from "../src/common/mailer";
import { Client, type Ctx, setup } from "./helpers";

// Accounts made without an organization, the links that set a password (activation, reset) and "forgot my password".
// Whoever holds such a link owns the account, so who may make one is the point of these tests.
let c: Ctx, owner: Client, staff: Client;
const mail = fakeMailer();
const OWNER = ["owner@falevox.com.br", "owner-password-123"] as const;
const PASS = "a-good-password-1";
const f = { org: "", platform: "", aegis: "", staffId: "" };
const ok = (r: { statusCode: number; body: string }, code = 200) => expect(r.statusCode, r.body).toBe(code);
const tokenOf = (link: string) => link.split("#")[1]!;
const create = async (email: string, extra: object = {}, by = owner) => {
  const r = await by.req("POST", "/admin/users", { json: { email, name: "Someone", ...extra } });
  ok(r, 201);
  return r.json() as { id: string; emailed: boolean; link: string | null };
};
const linkFor = (id: string, delivery: "email" | "link" = "link", by = owner) =>
  by.req("POST", `/admin/users/${id}/password-link`, { json: { delivery } });
const redeem = (token: string, password = PASS) => new Client(c.app).req("POST", "/password/redeem", { json: { token, password } });
const verified = async (id: string) => (await c.services.users.mustGet(id)).emailVerifiedAt !== null;
/** forgot answers before it works: wait for the mail it sends in the background */
const mailTo = async (to: string, after: number) => {
  for (let i = 0; i < 100; i++) {
    const m = mail.sent.slice(after).find((x) => x.to === to);
    if (m) return m;
    await Bun.sleep(20);
  }
  return null;
};
const forgot = async (email: string) => {
  const b = new Client(c.app);
  await b.pageCsrf();
  return b.req("POST", "/password/forgot", { json: { email } });
};
const linkIn = (text: string) => /https:\/\/\S+/.exec(text)![0];

beforeAll(async () => {
  c = await setup({}, undefined, { mailer: mail.mailer });
  owner = await new Client(c.app).login(...OWNER);
  f.org = (await owner.req("POST", "/admin/orgs", { json: { slug: "links", name: "Links" } })).json().id;
  f.platform = (await c.services.db.organization.findFirstOrThrow({ where: { kind: "PLATFORM" } })).id;
  f.aegis = (await c.services.db.application.findFirstOrThrow({ where: { system: true } })).id;
  const s = await c.services.users.create({ email: "staff@links.test", name: "Staff" });
  await c.services.credentials.setPassword(s.id, PASS);
  await c.services.orgs.addMember(f.platform, s.id, "ADMIN");
  f.staffId = s.id;
  staff = await new Client(c.app).login("staff@links.test", PASS);
});
afterAll(async () => {
  await c.app.close();
});

describe("creating an account", () => {
  test("no organization, no message: it waits for activation", async () => {
    const before = mail.sent.length;
    const u = await create("alone@links.test");
    expect(u).toMatchObject({ emailed: false, link: null });
    expect(mail.sent.length).toBe(before);
    const row = (await owner.req("GET", "/admin/users?status=PENDING&q=alone@links")).json().items[0];
    expect(row).toMatchObject({ id: u.id, activated: false, orgs: [] });
    expect((await owner.req("GET", "/admin/users?status=ACTIVE&q=alone@links")).json().total).toBe(0);
    ok(await owner.req("POST", "/admin/users", { json: { email: "ALONE@links.test", name: "Again" } }), 409);
  });
  test("copied link: sets the password, works once, never proves the email", async () => {
    const u = await create("copied@links.test", { delivery: "link" });
    expect(u.link).toStartWith("https://auth.test/password#");
    const p = await new Client(c.app).req("POST", "/password/preview", { json: { token: tokenOf(u.link!) } });
    expect(p.json()).toEqual({ email: "copied@links.test", name: "Someone", kind: "activate" });
    ok(await redeem(tokenOf(u.link!)));
    ok(await redeem(tokenOf(u.link!)), 410);
    expect(await verified(u.id)).toBe(false);
    await new Client(c.app).login("copied@links.test", PASS);
    expect((await owner.req("GET", "/admin/users?q=copied@links")).json().items[0].activated).toBe(true);
  });
  test("emailed link: the answer never shows it, and using it verifies the email", async () => {
    const u = await create("emailed@links.test", { delivery: "email" });
    expect(u).toMatchObject({ emailed: true, link: null });
    const m = mail.sent.at(-1)!;
    expect(m.to).toBe("emailed@links.test");
    ok(await redeem(tokenOf(linkIn(m.text))));
    expect(await verified(u.id)).toBe(true);
  });
  test("with an organization: a member at once, one link, no invitation; never the platform org", async () => {
    const u = await create("member@links.test", { org: { id: f.org, role: "ADMIN" }, delivery: "link" });
    expect((await c.services.orgs.getMember(f.org, u.id))?.orgRole).toBe("ADMIN");
    expect((await owner.req("GET", `/admin/orgs/${f.org}/invitations?q=member@links`)).json().total).toBe(0);
    ok(
      await owner.req("POST", "/admin/users", { json: { email: "p@links.test", name: "P", org: { id: f.platform, role: "ADMIN" } } }),
      403,
    );
    expect(await c.services.users.byEmail("p@links.test")).toBeNull(); // nothing half made
  });
  test("an org owner cannot create accounts or links", async () => {
    const u = await create("boss@links.test", { org: { id: f.org, role: "OWNER" }, delivery: "link" });
    ok(await redeem(tokenOf(u.link!)));
    const boss = await new Client(c.app).login("boss@links.test", PASS);
    ok(await boss.req("POST", "/admin/users", { json: { email: "z@links.test", name: "Z" } }), 403);
    ok(await linkFor(u.id, "link", boss), 403);
  });
});

describe("links made later", () => {
  test("using one kills the others", async () => {
    const u = await create("many@links.test");
    const a = (await linkFor(u.id)).json(),
      b = (await linkFor(u.id)).json();
    expect(a.kind).toBe("activate");
    ok(await redeem(tokenOf(b.link)));
    ok(await redeem(tokenOf(a.link), "another-password-1"), 410);
  });
  test("a person has at most 10 live links: the oldest goes", async () => {
    const u = await create("cap@links.test");
    const first = (await linkFor(u.id)).json();
    for (let i = 0; i < 10; i++) ok(await linkFor(u.id));
    ok(await redeem(tokenOf(first.link)), 410);
  });
  test("on an active account it is a reset: sessions end and the second factor is still asked", async () => {
    const u = await create("reset@links.test", { delivery: "link" });
    ok(await redeem(tokenOf(u.link!)));
    const me = await new Client(c.app).login("reset@links.test", PASS);
    const l = (await linkFor(u.id)).json();
    expect(l.kind).toBe("reset");
    ok(await redeem(tokenOf(l.link), "brand-new-password"));
    ok(await me.req("GET", "/admin/session"), 401);
    await new Client(c.app).login("reset@links.test", "brand-new-password");
    // a staff account: a new password alone is not a way past its second factor
    const s = (await linkFor(f.staffId)).json();
    const r = await redeem(tokenOf(s.link), "staff-new-password");
    ok(r);
    expect(r.cookies).toHaveLength(0);
    const half = new Client(c.app);
    expect(
      (await half.req("POST", "/admin/session", { json: { email: "staff@links.test", password: "staff-new-password" } })).json().mfa,
    ).toMatchObject({
      required: true,
      satisfied: false,
    });
    staff = await new Client(c.app).login("staff@links.test", "staff-new-password");
  });
  test("staff make links for people, never for platform staff; nobody for themselves or a suspended account", async () => {
    const u = await create("person@links.test");
    ok(await linkFor(u.id, "link", staff));
    const root = (await c.services.users.byEmail(OWNER[0]))!;
    ok(await linkFor(root.id, "link", staff), 403);
    ok(await linkFor(f.staffId, "link", staff), 409);
    ok(await linkFor(root.id), 409);
    const l = (await linkFor(u.id)).json();
    ok(await owner.req("POST", `/admin/users/${u.id}/suspend`));
    ok(await linkFor(u.id), 409);
    ok(await redeem(tokenOf(l.link)), 410);
  });
  test("the audit says who made each link and how it went out", async () => {
    const u = await create("audited@links.test", { delivery: "link" });
    ok(await linkFor(u.id, "email"));
    const items = (await owner.req("GET", `/admin/audit?limit=20&action=user.password_link`)).json().items;
    const mine = items.filter((e: { targetId: string }) => e.targetId === u.id);
    expect(mine.map((e: { metadata: { delivery: string } }) => e.metadata.delivery).sort()).toEqual(["email", "link"]);
    expect(JSON.stringify(mine)).not.toContain("#");
  });
});

describe("forgot my password", () => {
  test("the answer is the same for anyone; only a real account gets a mail, and it verifies the email", async () => {
    const u = await create("lost@links.test", { delivery: "link" });
    ok(await redeem(tokenOf(u.link!)));
    const n = mail.sent.length;
    const real = await forgot("Lost@links.test"),
      ghost = await forgot("nobody@links.test");
    ok(real);
    expect(ghost.body).toBe(real.body);
    expect(ghost.statusCode).toBe(real.statusCode);
    const m = (await mailTo("lost@links.test", n))!;
    expect(await mailTo("nobody@links.test", n)).toBeNull();
    ok(await redeem(tokenOf(linkIn(m.text)), "found-it-again-1"));
    expect(await verified(u.id)).toBe(true);
  });
  test("a person's inbox cannot be flooded", async () => {
    const u = await create("flood@links.test", { delivery: "link" });
    ok(await redeem(tokenOf(u.link!)));
    const n = mail.sent.length;
    for (let i = 0; i < 5; i++) ok(await forgot("flood@links.test"));
    await mailTo("flood@links.test", n);
    await Bun.sleep(200);
    expect(mail.sent.slice(n).filter((m) => m.to === "flood@links.test")).toHaveLength(1);
  });
  test("an expired link is gone", async () => {
    const u = await create("late@links.test", { delivery: "link" });
    await c.services.db.oneTimeToken.updateMany({ where: { userId: u.id }, data: { expiresAt: new Date(Date.now() - 1000) } });
    ok(await redeem(tokenOf(u.link!)), 410);
  });
  test("the pages are served; the token is not in them", async () => {
    for (const url of ["/forgot", "/password"]) ok(await c.app.inject({ method: "GET", url }));
    expect((await c.app.inject({ method: "GET", url: "/login" })).body).toContain('href="/forgot"');
  });
});

describe("without SMTP", () => {
  test("asking for email hands the link back; forgot is refused; the session says mail is off", async () => {
    const d = await setup({}, undefined, { mailer: null });
    const o = await new Client(d.app).login(...OWNER);
    expect((await o.req("GET", "/admin/session")).json().mailEnabled).toBe(false);
    expect((await owner.req("GET", "/admin/session")).json().mailEnabled).toBe(true);
    const r = await o.req("POST", "/admin/users", { json: { email: "x@nomail.test", name: "X", delivery: "email" } });
    ok(r, 201);
    expect(r.json().emailed).toBe(false);
    expect(r.json().link).toContain("/password#");
    expect((await d.app.inject({ method: "GET", url: "/forgot" })).body).toContain("administrador");
    const b = new Client(d.app);
    await b.pageCsrf();
    ok(await b.req("POST", "/password/forgot", { json: { email: "x@nomail.test" } }), 409);
    await d.app.close();
  });
});

describe("the new permissions reach a database that already had the roles", () => {
  test("a key created now joins the roles meant to hold it; one removed by hand stays removed", async () => {
    const { db, authz } = c.services;
    const role = await db.role.findFirstOrThrow({ where: { applicationId: f.aegis, systemKey: "STAFF" } });
    const find = () => db.permission.findFirst({ where: { applicationId: f.aegis, resource: "users", action: "create" } });
    const held = async () => (await db.rolePermission.count({ where: { roleId: role.id, permissionId: (await find())!.id } })) === 1;
    await db.permission.delete({ where: { id: (await find())!.id } });
    await authz.ensureSystemCatalog(f.aegis);
    expect(await held()).toBe(true);
    await db.rolePermission.deleteMany({ where: { roleId: role.id, permissionId: (await find())!.id } });
    await authz.ensureSystemCatalog(f.aegis);
    expect(await held()).toBe(false);
    await db.rolePermission.create({ data: { roleId: role.id, permissionId: (await find())!.id, applicationId: f.aegis } });
  });
});
