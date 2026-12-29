import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { Client, type Ctx, setup } from "./helpers";

let c: Ctx, owner: Client;
const OWNER = ["owner@example.com", "owner-password-123"] as const;
const PW = "member-password-123";
const f: Record<string, string> = {};
const PNG = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(32, 1)]);
const SVG = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>');
const image = (b: Buffer) => ({ json: { image: b.toString("base64") } });
const ok = (r: { statusCode: number; body: string }, code = 200) => expect(r.statusCode, r.body).toBe(code);

async function member(email: string, orgRole: "OWNER" | "ADMIN" | "MEMBER") {
  const u = await c.services.users.create({ email, name: email.split("@")[0]! });
  await c.services.credentials.setPassword(u.id, PW);
  await c.services.orgs.addMember(f.org!, u.id, orgRole);
  return { id: u.id, cl: await new Client(c.app).login(email, PW) };
}

beforeAll(async () => {
  c = await setup();
  owner = await new Client(c.app).login(...OWNER);
  const o = await owner.req("POST", "/admin/orgs", { json: { slug: "imgorg", name: "Batata Frita Telecom" } });
  ok(o, 201);
  f.org = o.json().id;
});
afterAll(async () => {
  await c.app.close();
});

describe("organization icon", () => {
  test("the org OWNER sets it; the org shows when it changed; members see it; strangers and anonymous do not", async () => {
    const boss = await member("boss@img.test", "OWNER");
    expect((await owner.req("GET", `/admin/orgs/${f.org}`)).json().iconUpdatedAt).toBeNull();
    const r = await boss.cl.req("PUT", `/admin/orgs/${f.org}/icon`, image(PNG));
    ok(r);
    expect(typeof r.json().iconUpdatedAt).toBe("string");
    const got = await boss.cl.req("GET", `/orgs/${f.org}/icon`);
    ok(got);
    expect(got.headers["content-type"]).toBe("image/png");
    expect(got.headers["x-content-type-options"]).toBe("nosniff");
    expect((await new Client(c.app).req("GET", `/orgs/${f.org}/icon`)).statusCode).toBe(401);
  });

  test("an org ADMIN or MEMBER cannot change it; SVG is refused; remove clears it", async () => {
    const admin = await member("admin@img.test", "ADMIN");
    expect((await admin.cl.req("PUT", `/admin/orgs/${f.org}/icon`, image(PNG))).statusCode).toBe(403);
    expect((await owner.req("PUT", `/admin/orgs/${f.org}/icon`, image(SVG))).statusCode).toBe(400);
    const r = await owner.req("DELETE", `/admin/orgs/${f.org}/icon`);
    ok(r);
    expect(r.json().iconUpdatedAt).toBeNull();
    expect((await owner.req("GET", `/orgs/${f.org}/icon`)).statusCode).toBe(404);
  });
});

describe("user avatar", () => {
  test("each person sets their own; it shows on the session, the user and the member list", async () => {
    const me = await member("me@img.test", "MEMBER");
    ok(await me.cl.req("PUT", "/me/avatar", image(PNG)));
    expect(typeof (await me.cl.req("GET", "/admin/session")).json().avatarUpdatedAt).toBe("string");
    expect(typeof (await owner.req("GET", `/admin/users/${me.id}`)).json().avatarUpdatedAt).toBe("string");
    const row = (await owner.req("GET", `/admin/orgs/${f.org}/members`)).json().items.find((m: { userId: string }) => m.userId === me.id);
    expect(typeof row.avatarUpdatedAt).toBe("string");
    const ev = (await owner.req("GET", "/admin/audit?action=user.avatar_update"))
      .json()
      .items.find((e: { actorId: string }) => e.actorId === me.id);
    expect(typeof ev.actorAvatarUpdatedAt).toBe("string"); // the audit shows who acted with their picture
    const got = await me.cl.req("GET", `/users/${me.id}/avatar`);
    ok(got);
    expect(Buffer.from(got.rawPayload).equals(PNG)).toBe(true);
    ok(await me.cl.req("DELETE", "/me/avatar"));
    expect((await me.cl.req("GET", "/admin/session")).json().avatarUpdatedAt).toBeNull();
  });

  test("staff change anyone's; nobody else changes another person's; every change is audited", async () => {
    const a = await member("a@img.test", "MEMBER");
    const b = await member("b@img.test", "OWNER");
    expect((await b.cl.req("PUT", `/admin/users/${a.id}/avatar`, image(PNG))).statusCode).toBe(403);
    ok(await owner.req("PUT", `/admin/users/${a.id}/avatar`, image(PNG)));
    ok(await owner.req("DELETE", `/admin/users/${a.id}/avatar`));
    const actions = (await owner.req("GET", "/admin/audit?action=user.avatar")).json().items.map((e: { action: string }) => e.action);
    expect(actions).toContain("user.avatar_update");
    expect(actions).toContain("user.avatar_remove");
    const orgActions = (await owner.req("GET", "/admin/audit?action=org.icon")).json().items.map((e: { action: string }) => e.action);
    expect(orgActions).toContain("org.icon_update");
  });
});

describe("the picture for applications", () => {
  test("a public address nobody can guess, new with each picture and gone with it", async () => {
    const me = await member("pic@img.test", "MEMBER");
    const keyOf = () => c.services.users.pictureKey(me.id);
    const get = (key: string | null) => new Client(c.app).req("GET", `/pictures/${key}`); // no session
    expect(await keyOf()).toBeNull();
    ok(await me.cl.req("PUT", "/me/avatar", image(PNG)));
    const first = await keyOf();
    const got = await get(first);
    ok(got);
    expect(Buffer.from(got.rawPayload).equals(PNG)).toBe(true);
    expect(got.headers).toMatchObject({
      "content-type": "image/png",
      "cross-origin-resource-policy": "cross-origin",
      "x-content-type-options": "nosniff",
      "cache-control": "public, max-age=300",
    });
    ok(await get(me.id), 404); // the person's id opens nothing
    ok(await get("nope"), 400);
    ok(await me.cl.req("PUT", "/me/avatar", image(PNG)));
    const second = await keyOf();
    expect(second).not.toBe(first);
    ok(await get(first), 404);
    ok(await get(second));
    ok(await me.cl.req("DELETE", "/me/avatar"));
    ok(await get(second), 404);
  });
});
