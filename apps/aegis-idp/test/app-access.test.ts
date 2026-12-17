import { afterAll, beforeAll, expect, test } from "bun:test";
import { Client, type Ctx, setup } from "./helpers";

let c: Ctx, owner: Client;
const OWNER = ["owner@falevox.com.br", "owner-password-123"] as const;
const ok = (r: { statusCode: number; body: string }, code = 200) => expect(r.statusCode, r.body).toBe(code);

beforeAll(async () => {
  c = await setup();
  owner = await new Client(c.app).login(...OWNER);
});
afterAll(async () => {
  await c.app.close();
});

test("the console's Acesso switch: access with no roles is kept; removing it drops the record", async () => {
  const org = (await owner.req("POST", "/admin/orgs", { json: { slug: "accorg", name: "Acc Org" } })).json().id;
  const app = (
    await owner.req("POST", "/admin/apps", { json: { slug: "accapp", name: "Acc App", redirectUris: ["http://localhost/cb"] } })
  ).json().id;
  ok(await owner.req("PUT", `/admin/orgs/${org}/apps/${app}`));
  const u = await c.services.users.create({ email: "acc@acc.test", name: "Acc" });
  const m = await c.services.orgs.addMember(org, u.id, "MEMBER");
  const path = `/admin/orgs/${org}/members/${m.id}/apps`;

  ok(await owner.req("PUT", `${path}/${app}`, { json: { roleIds: [] } }));
  expect((await owner.req("GET", path)).json().map((a: { applicationId: string }) => a.applicationId)).toEqual([app]);

  ok(await owner.req("DELETE", `${path}/${app}`));
  expect((await owner.req("GET", path)).json()).toEqual([]);
});

test("users: the search runs on the server, over everyone (not only the first page)", async () => {
  for (let i = 0; i < 55; i++) await c.services.users.create({ email: `bulk${i}@bulk.test`, name: `Bulk ${i}` });
  await c.services.users.create({ email: "zz-needle@find.test", name: "Agulha No Palheiro" });
  await new Promise((r) => setTimeout(r, 5));
  for (let i = 0; i < 55; i++) await c.services.users.create({ email: `later${i}@bulk.test`, name: `Later ${i}` });
  expect((await owner.req("GET", "/admin/users")).json().items.some((u: { email: string }) => u.email === "zz-needle@find.test")).toBe(
    false,
  );
  const byEmail = (await owner.req("GET", "/admin/users?q=NEEDLE")).json().items;
  expect(byEmail.map((u: { email: string }) => u.email)).toEqual(["zz-needle@find.test"]);
  expect((await owner.req("GET", "/admin/users?q=palheiro")).json().items).toHaveLength(1);
  expect((await owner.req("GET", `/admin/users?q=${"x".repeat(101)}`)).statusCode).toBe(400);
});

test("org scope: apps entitled to an org, users who are members of it", async () => {
  const org = (await owner.req("POST", "/admin/orgs", { json: { slug: "scopeorg", name: "Scope Org" } })).json().id;
  const mk = async (slug: string) =>
    (await owner.req("POST", "/admin/apps", { json: { slug, name: slug, redirectUris: ["http://localhost/cb"] } })).json().id;
  const inApp = await mk("scopein");
  await mk("scopeout");
  ok(await owner.req("PUT", `/admin/orgs/${org}/apps/${inApp}`));
  // every org also has the system app (aegis); the hand-entitled ones come with it
  const scoped = (await owner.req("GET", `/admin/apps?orgId=${org}`)).json().items as { id: string; system: boolean }[];
  expect(scoped.filter((a) => !a.system).map((a) => a.id)).toEqual([inApp]);

  const member = await c.services.users.create({ email: "inside@scope.test", name: "Inside" });
  await c.services.users.create({ email: "outside@scope.test", name: "Outside" });
  await c.services.orgs.addMember(org, member.id, "MEMBER");
  expect((await owner.req("GET", `/admin/users?orgId=${org}`)).json().items.map((u: { email: string }) => u.email)).toEqual([
    "inside@scope.test",
  ]);
  expect((await owner.req("GET", `/admin/users?orgId=${org}&q=outside`)).json().items).toEqual([]);
  expect((await owner.req("GET", "/admin/users?orgId=not-a-uuid")).statusCode).toBe(400);
});
