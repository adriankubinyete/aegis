import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { Client, type Ctx, setup } from "./helpers";

let c: Ctx, owner: Client;
const OWNER = ["owner@example.com", "owner-password-123"] as const;
const ok = (r: { statusCode: number; body: string }, code = 200) => expect(r.statusCode, r.body).toBe(code);
const f = { a: "", b: "", role: "", perm: "" };
const mkApp = async (slug: string) =>
  (await owner.req("POST", "/admin/apps", { json: { slug, name: slug, redirectUris: ["http://localhost/cb"] } })).json().id as string;
const actions = async (app: string, qs = "") =>
  ((await owner.req("GET", `/admin/apps/${app}/audit?limit=200${qs}`)).json().items as { action: string }[]).map((e) => e.action);

beforeAll(async () => {
  c = await setup();
  owner = await new Client(c.app).login(...OWNER);
  f.a = await mkApp("auda");
  f.b = await mkApp("audb");
  // app A: a role, a permission, the matrix, a rename, a role deleted
  f.role = (await owner.req("POST", `/admin/apps/${f.a}/roles`, { json: { name: "viewer" } })).json().id;
  f.perm = (await owner.req("POST", `/admin/apps/${f.a}/permissions`, { json: { resource: "panel", action: "read" } })).json().id;
  ok(await owner.req("PUT", `/admin/apps/${f.a}/role-permissions`, { json: { roles: [{ roleId: f.role, permissionIds: [f.perm] }] } }));
  ok(await owner.req("PATCH", `/admin/apps/${f.a}`, { json: { name: "Audit A" } }));
  const gone = (await owner.req("POST", `/admin/apps/${f.a}/roles`, { json: { name: "temp" } })).json().id;
  ok(await owner.req("DELETE", `/admin/roles/${gone}`));
  // a member's access to app A
  const org = (await owner.req("POST", "/admin/orgs", { json: { slug: "audorg", name: "Aud Org" } })).json().id;
  ok(await owner.req("PUT", `/admin/orgs/${org}/apps/${f.a}`));
  const u = await c.services.users.create({ email: "m@aud.test", name: "M" });
  const m = await c.services.orgs.addMember(org, u.id, "MEMBER");
  ok(await owner.req("PUT", `/admin/orgs/${org}/members/${m.id}/apps/${f.a}`, { json: { roleIds: [f.role] } }));
  // app B: its own events, which must never show up in A's
  await owner.req("POST", `/admin/apps/${f.b}/roles`, { json: { name: "other" } });
  await owner.req("POST", `/admin/apps/${f.b}/permissions`, { json: { resource: "x", action: "y" } });
});
afterAll(async () => {
  await c.app.close();
});

describe("an application's own audit", () => {
  test("every event about the app, whatever its target (the app, a role, a permission, a member's access)", async () => {
    const got = await actions(f.a);
    for (const a of [
      "application.create",
      "application.update",
      "role.create",
      "role.delete",
      "permission.create",
      "role.permissions.set",
      "app_access.set",
    ])
      expect(got).toContain(a);
  });
  test("never another app's events; the app is fixed by the server, not by a filter", async () => {
    const b = await actions(f.b);
    expect(b.sort()).toEqual(["application.create", "permission.create", "role.create"]);
    const a = (await owner.req("GET", `/admin/apps/${f.a}/audit?limit=200&orgId=00000000-0000-4000-8000-000000000000`)).json().items;
    expect(a).toEqual([]); // the org filter narrows inside the app, it never widens it
  });
  test("the same filters as the audit page: action prefix and paging", async () => {
    expect(await actions(f.a, "&action=role.")).toEqual(expect.arrayContaining(["role.create", "role.delete", "role.permissions.set"]));
    expect((await actions(f.a, "&action=role.")).every((x) => x.startsWith("role."))).toBe(true);
    const p1 = (await owner.req("GET", `/admin/apps/${f.a}/audit?limit=2`)).json();
    expect(p1.items).toHaveLength(2);
    expect(p1.nextCursor).toBeTruthy();
    // the total counts every match (all pages), for the "50 de 120 eventos" counter
    expect(p1.total).toBe((await actions(f.a)).length);
    const p2 = (await owner.req("GET", `/admin/apps/${f.a}/audit?limit=2&cursor=${encodeURIComponent(p1.nextCursor)}`)).json();
    expect(p2.total).toBe(p1.total);
    // a numbered page is the same page, and the last one says there is no more
    const numbered = (await owner.req("GET", `/admin/apps/${f.a}/audit?limit=2&offset=2`)).json();
    expect(numbered.items).toEqual(p2.items);
    const last = (await owner.req("GET", `/admin/apps/${f.a}/audit?limit=2&offset=${p1.total - 1}`)).json();
    expect(last.items).toHaveLength(1);
    expect(last.nextCursor).toBeNull();
    ok(await owner.req("GET", `/admin/apps/${f.a}/audit?offset=-1`), 400);
  });
  test("an unknown app is a 404; a person outside platform staff is refused", async () => {
    ok(await owner.req("GET", "/admin/apps/00000000-0000-4000-8000-000000000000/audit"), 404);
    const u = await c.services.users.create({ email: "plain@aud.test", name: "Plain" });
    await c.services.credentials.setPassword(u.id, "plain-person-pass-1");
    const plain = await new Client(c.app).login("plain@aud.test", "plain-person-pass-1");
    expect((await plain.req("GET", `/admin/apps/${f.a}/audit`)).statusCode).toBe(403);
  });
});
