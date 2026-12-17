import { afterAll, beforeAll, expect, test } from "bun:test";
import { Client, type Ctx, setup } from "./helpers";

// The person's own profile: the name, and where they belong.
let c: Ctx, owner: Client, ana: Client;
const PASS = "a-good-password-1";
const f: Record<string, string> = {};
const ok = (r: { statusCode: number; body: string }, code = 200) => expect(r.statusCode, r.body).toBe(code);

beforeAll(async () => {
  c = await setup();
  owner = await new Client(c.app).login("owner@falevox.com.br", "owner-password-123");
  for (const [slug, name] of [
    ["zeta", "Zeta"],
    ["acme", "Acme"],
    ["none", "Not Hers"],
  ] as const)
    f[slug] = (await owner.req("POST", "/admin/orgs", { json: { slug, name } })).json().id;
  f.app = (
    await owner.req("POST", "/admin/apps", { json: { slug: "sofon", name: "Sofon", redirectUris: ["http://localhost/cb"] } })
  ).json().id;
  f.role = (await owner.req("POST", `/admin/apps/${f.app}/roles`, { json: { name: "agente" } })).json().id;
  for (const o of ["zeta", "acme", "none"]) ok(await owner.req("PUT", `/admin/orgs/${f[o]}/apps/${f.app}`));
  const u = await c.services.users.create({ email: "ana@me.test", name: "Ana" });
  f.ana = u.id;
  await c.services.credentials.setPassword(u.id, PASS);
  await c.services.orgs.addMember(f.zeta!, u.id, "MEMBER");
  f.member = (await c.services.orgs.addMember(f.acme!, u.id, "ADMIN")).id;
  ok(await owner.req("PUT", `/admin/orgs/${f.acme}/members/${f.member}/apps/${f.app}`, { json: { roleIds: [f.role] } }));
  ana = await new Client(c.app).login("ana@me.test", PASS);
});
afterAll(() => c.app.close());

const mine = async () => {
  const r = await ana.req("GET", "/me/orgs");
  ok(r);
  return r.json() as { name: string; orgRole: string; active: boolean; apps: { name: string; roles: string[]; open: boolean }[] }[];
};

test("my organizations by name, with my role and only the applications I can use", async () => {
  const [acme, zeta, ...rest] = await mine();
  expect(rest).toEqual([]);
  expect(acme).toMatchObject({ name: "Acme", orgRole: "ADMIN", active: true, apps: [{ name: "Sofon", roles: ["agente"], open: true }] });
  expect(zeta).toMatchObject({ name: "Zeta", orgRole: "MEMBER", apps: [] }); // entitled there, but not given to her
  ok(await new Client(c.app).req("GET", "/me/orgs"), 401);
});

test("suspended: it says so, and nothing is open", async () => {
  ok(await owner.req("POST", `/admin/apps/${f.app}/suspend`));
  expect((await mine())[0]).toMatchObject({ active: true, apps: [{ open: false }] });
  ok(await owner.req("POST", `/admin/apps/${f.app}/unsuspend`));
  ok(await owner.req("POST", `/admin/orgs/${f.acme}/members/${f.member}/suspend`));
  expect((await mine())[0]).toMatchObject({ active: false, apps: [{ open: false }] });
});

test("my name: trimmed, bounded, audited, and nothing else can be changed with it", async () => {
  const r = await ana.req("PATCH", "/me", { json: { name: "  Ana Souza ", email: "root@me.test", status: "SUSPENDED" } });
  ok(r);
  expect(r.json()).toMatchObject({ id: f.ana, name: "Ana Souza", email: "ana@me.test", status: "ACTIVE" });
  expect((await ana.req("GET", "/admin/session")).json().name).toBe("Ana Souza");
  for (const name of ["", "   ", "x".repeat(121)]) ok(await ana.req("PATCH", "/me", { json: { name } }), 400);
  ok(await new Client(c.app).req("PATCH", "/me", { json: { name: "x" } }), 401);
  const ev = (await owner.req("GET", "/admin/audit?action=user.update")).json().items;
  expect(ev).toHaveLength(1);
  expect(ev[0]).toMatchObject({ actorId: f.ana, targetId: f.ana, metadata: { from: "Ana", to: "Ana Souza" } });
});
