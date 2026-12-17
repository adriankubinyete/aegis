import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { Client, type Ctx, setup } from "./helpers";

let c: Ctx, owner: Client;
const OWNER = ["owner@falevox.com.br", "owner-password-123"] as const;
const ok = (r: { statusCode: number; body: string }, code = 200) => expect(r.statusCode, r.body).toBe(code);
const f: Record<string, string> = {};

beforeAll(async () => {
  c = await setup();
  owner = await new Client(c.app).login(...OWNER);
  const mk = async (slug: string) =>
    (await owner.req("POST", "/admin/apps", { json: { slug, name: slug, redirectUris: ["http://localhost/cb"] } })).json().id;
  f.app = await mk("bulkapp");
  f.other = await mk("otherapp");
  for (const [resource, action] of [
    ["panel", "read"],
    ["panel", "write"],
    ["panel.alerts", "read"],
    ["panelx", "read"],
    ["files", "read"],
  ])
    ok(await owner.req("POST", `/admin/apps/${f.app}/permissions`, { json: { resource, action } }), 201);
  ok(await owner.req("POST", `/admin/apps/${f.other}/permissions`, { json: { resource: "panel", action: "read" } }), 201);
});
afterAll(async () => {
  await c.app.close();
});
const keys = async (app: string) =>
  ((await owner.req("GET", `/admin/apps/${app}/permissions`)).json() as { key: string }[]).map((p) => p.key).sort();

describe("bulk delete", () => {
  test("a resource takes its whole branch (panel and panel.alerts, not panelx), in that app only, one audit event", async () => {
    const r = await owner.req("POST", `/admin/apps/${f.app}/permissions/delete`, { json: { resource: "panel" } });
    ok(r);
    expect(r.json().deleted.sort()).toEqual(["bulkapp:panel.alerts:read", "bulkapp:panel:read", "bulkapp:panel:write"]);
    expect(await keys(f.app!)).toEqual(["bulkapp:files:read", "bulkapp:panelx:read"]);
    expect(await keys(f.other!)).toEqual(["otherapp:panel:read"]);
    const ev = (await owner.req("GET", "/admin/audit?action=permission.delete_many")).json().items;
    expect(ev).toHaveLength(1);
    expect(ev[0].metadata.keys).toHaveLength(3);
  });

  test("by ids: only ids of this app count; an empty request is refused", async () => {
    const otherIds = ((await owner.req("GET", `/admin/apps/${f.other}/permissions`)).json() as { id: string }[]).map((p) => p.id);
    expect((await owner.req("POST", `/admin/apps/${f.app}/permissions/delete`, { json: { permissionIds: otherIds } })).statusCode).toBe(
      422,
    );
    expect((await owner.req("POST", `/admin/apps/${f.app}/permissions/delete`, { json: {} })).statusCode).toBe(400);
    const ids = ((await owner.req("GET", `/admin/apps/${f.app}/permissions`)).json() as { id: string }[]).map((p) => p.id);
    ok(await owner.req("POST", `/admin/apps/${f.app}/permissions/delete`, { json: { permissionIds: ids } }));
    expect(await keys(f.app!)).toEqual([]);
  });

  test("roles in bulk; the aegis app keeps its permissions and its system roles", async () => {
    const r1 = (await owner.req("POST", `/admin/apps/${f.app}/roles`, { json: { name: "one" } })).json().id;
    const r2 = (await owner.req("POST", `/admin/apps/${f.app}/roles`, { json: { name: "two" } })).json().id;
    ok(await owner.req("POST", `/admin/apps/${f.app}/roles/delete`, { json: { roleIds: [r1, r2] } }));
    expect((await owner.req("GET", `/admin/apps/${f.app}/roles`)).json()).toEqual([]);
    const aegis = (await c.services.db.application.findUniqueOrThrow({ where: { slug: "aegis" } })).id;
    expect((await owner.req("POST", `/admin/apps/${aegis}/permissions/delete`, { json: { resource: "members" } })).statusCode).toBe(409);
    const sys = ((await owner.req("GET", `/admin/apps/${aegis}/roles`)).json() as { id: string }[]).map((r) => r.id);
    expect((await owner.req("POST", `/admin/apps/${aegis}/roles/delete`, { json: { roleIds: sys } })).statusCode).toBe(409);
  });
});

describe("delete an application", () => {
  test("refused while an org is entitled (and for aegis); then gone, with its roles and permissions", async () => {
    const app = (
      await owner.req("POST", "/admin/apps", { json: { slug: "goneapp", name: "Gone", redirectUris: ["http://localhost/cb"] } })
    ).json().id;
    ok(await owner.req("POST", `/admin/apps/${app}/permissions`, { json: { resource: "x", action: "read" } }), 201);
    const org = (await owner.req("POST", "/admin/orgs", { json: { slug: "goneorg", name: "Gone Org" } })).json().id;
    ok(await owner.req("PUT", `/admin/orgs/${org}/apps/${app}`));
    const busy = await owner.req("DELETE", `/admin/apps/${app}`);
    expect(busy.statusCode).toBe(409);
    expect(busy.body).toContain("goneorg");
    ok(await owner.req("DELETE", `/admin/orgs/${org}/apps/${app}`));
    ok(await owner.req("DELETE", `/admin/apps/${app}`));
    expect((await owner.req("GET", `/admin/apps/${app}`)).statusCode).toBe(404);
    expect(await c.services.db.permission.count({ where: { applicationId: app } })).toBe(0);
    const aegis = (await c.services.db.application.findUniqueOrThrow({ where: { slug: "aegis" } })).id;
    expect((await owner.req("DELETE", `/admin/apps/${aegis}`)).statusCode).toBe(409);
    expect((await owner.req("GET", "/admin/audit?action=application.delete")).json().items).toHaveLength(1);
  });
});

describe("suspend an application (compromised)", () => {
  test("sign-ins and token calls stop, its refresh families are revoked; unsuspend brings it back; aegis cannot", async () => {
    const a = (
      await owner.req("POST", "/admin/apps", { json: { slug: "hotapp", name: "Hot", redirectUris: ["http://localhost/cb"] } })
    ).json();
    const org = (await owner.req("POST", "/admin/orgs", { json: { slug: "hotorg", name: "Hot Org" } })).json().id;
    const u = await c.services.users.create({ email: "hot@hot.test", name: "Hot" });
    const fam = await c.services.db.refreshFamily.create({
      data: {
        userId: u.id,
        orgId: org,
        applicationId: a.id,
        sid: crypto.randomUUID(),
        scope: "openid",
        amr: ["pwd"],
        authTime: new Date(),
      },
    });
    const token = () =>
      new Client(c.app).req("POST", "/token", {
        form: {
          grant_type: "authorization_code",
          code: "nope",
          redirect_uri: "http://localhost/cb",
          code_verifier: "x".repeat(43),
          client_id: a.clientId,
        },
      });
    expect((await token()).json().error).toBe("invalid_grant"); // active: the client is fine, the code is not

    const s = await owner.req("POST", `/admin/apps/${a.id}/suspend`);
    ok(s);
    expect(s.json().status).toBe("SUSPENDED");
    expect((await token()).json().error).toBe("invalid_client");
    const authz = await new Client(c.app).req(
      "GET",
      `/authorize?response_type=code&client_id=${a.clientId}&redirect_uri=${encodeURIComponent("http://localhost/cb")}&scope=openid&code_challenge=${"x".repeat(43)}&code_challenge_method=S256`,
    );
    expect(authz.statusCode).not.toBe(302); // never sends the browser back to a suspended app
    expect((await c.services.db.refreshFamily.findUniqueOrThrow({ where: { id: fam.id } })).revokedAt).not.toBeNull();

    ok(await owner.req("POST", `/admin/apps/${a.id}/unsuspend`));
    expect((await token()).json().error).toBe("invalid_grant");
    const aegis = (await c.services.db.application.findUniqueOrThrow({ where: { slug: "aegis" } })).id;
    expect((await owner.req("POST", `/admin/apps/${aegis}/suspend`)).statusCode).toBe(409);
    const actions = (await owner.req("GET", "/admin/audit?action=application.")).json().items.map((e: { action: string }) => e.action);
    expect(actions).toContain("application.suspend");
    expect(actions).toContain("application.unsuspend");
  });
});
