import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { Client, type Ctx, setup } from "./helpers";

// The routes follow the Aegis permissions: an org owner reads its own company's users and audit, nothing more.
let c: Ctx, owner: Client, boss: Client, member: Client;
const OWNER = ["owner@falevox.com.br", "owner-password-123"] as const;
const ok = (r: { statusCode: number; body: string }, code = 200) => expect(r.statusCode, r.body).toBe(code);
const f = { acme: "", other: "", shared: "" };

const login = async (email: string, org: string, role: "OWNER" | "MEMBER") => {
  const u = await c.services.users.create({ email, name: email });
  await c.services.credentials.setPassword(u.id, "routes-pass-12");
  await c.services.orgs.addMember(org, u.id, role);
  return new Client(c.app).login(email, "routes-pass-12");
};

beforeAll(async () => {
  c = await setup();
  owner = await new Client(c.app).login(...OWNER);
  f.acme = (await owner.req("POST", "/admin/orgs", { json: { slug: "rtacme", name: "Rt Acme" } })).json().id;
  f.other = (await owner.req("POST", "/admin/orgs", { json: { slug: "rtother", name: "Rt Other" } })).json().id;
  boss = await login("boss@rt.test", f.acme, "OWNER");
  member = await login("member@rt.test", f.acme, "MEMBER");
  // someone in both orgs: the owner of acme must not learn about the other org
  const shared = await c.services.users.create({ email: "shared@rt.test", name: "Shared" });
  f.shared = shared.id;
  await c.services.orgs.addMember(f.acme, shared.id, "MEMBER");
  await c.services.orgs.addMember(f.other, shared.id, "MEMBER");
  await owner.req("PATCH", `/admin/orgs/${f.other}`, { json: { name: "Rt Other 2" } }); // an event in the other org
  await boss.req("PATCH", `/admin/orgs/${f.acme}`, { json: { name: "Rt Acme 2" } }); // an event in acme
});
afterAll(async () => {
  await c.app.close();
});

describe("an org owner, through the Aegis permissions", () => {
  test("lists the users of their own company, each with only that company", async () => {
    const r = await boss.req("GET", `/admin/users?orgId=${f.acme}&limit=200`);
    ok(r);
    const items = r.json().items as { id: string; orgs: { id: string }[] }[];
    expect(items.length).toBeGreaterThanOrEqual(3);
    for (const u of items) expect(u.orgs.map((o) => o.id)).toEqual([f.acme]);
    expect(items.some((u) => u.id === f.shared)).toBe(true);
  });
  test("reads the audit of their own company, only its events", async () => {
    const r = await boss.req("GET", `/admin/audit?orgId=${f.acme}&limit=200`);
    ok(r);
    const items = r.json().items as { orgId: string | null }[];
    expect(items.length).toBeGreaterThan(0);
    for (const e of items) expect(e.orgId).toBe(f.acme);
  });
  test("nothing at platform scope or in another org", async () => {
    ok(await boss.req("GET", "/admin/users"), 403);
    ok(await boss.req("GET", `/admin/users?orgId=${f.other}`), 403);
    ok(await boss.req("GET", "/admin/audit"), 403);
    ok(await boss.req("GET", `/admin/audit?orgId=${f.other}`), 403);
    ok(await boss.req("GET", `/admin/users/${f.shared}/overview`), 403); // the overview shows every org of the person
    ok(await boss.req("GET", "/admin/apps"), 403);
  });
  test("a plain member holds neither power", async () => {
    ok(await member.req("GET", `/admin/users?orgId=${f.acme}`), 403);
    ok(await member.req("GET", `/admin/audit?orgId=${f.acme}`), 403);
  });
  test("platform staff keep everything, with every org of each person", async () => {
    const u = (await owner.req("GET", `/admin/users?orgId=${f.acme}&q=shared@rt`)).json().items[0];
    expect(u.orgs.map((o: { id: string }) => o.id).sort()).toEqual([f.acme, f.other].sort());
    ok(await owner.req("GET", "/admin/audit"));
  });
});
