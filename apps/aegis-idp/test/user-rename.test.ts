import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { Client, type Ctx, giveAegis, setup } from "./helpers";

let c: Ctx, owner: Client;
const PASS = "a-good-password-1";
const ok = (r: { statusCode: number; body: string }, code = 200) => expect(r.statusCode, r.body).toBe(code);
const person = async (email: string) => {
  const u = await c.services.users.create({ email, name: "Person" });
  await c.services.credentials.setPassword(u.id, PASS);
  return u;
};
const rename = (who: Client, id: string, name: string) => who.req("PATCH", `/admin/users/${id}`, { json: { name } });

beforeAll(async () => {
  c = await setup();
  owner = await new Client(c.app).login("owner@example.com", "owner-password-123");
});
afterAll(async () => {
  await c.app.close();
});

describe("renaming a user", () => {
  test("an admin renames someone; the name is trimmed and the change is audited", async () => {
    const u = await person("named@ren.test");
    const r = await rename(owner, u.id, "  Nome Novo  ");
    ok(r);
    expect(r.json().name).toBe("Nome Novo");
    const ev = (await owner.req("GET", "/admin/audit?action=user.update")).json().items[0];
    expect(ev).toMatchObject({ targetId: u.id, metadata: { from: "Person", to: "Nome Novo" } });
  });

  test("bad names and unknown people are refused", async () => {
    const u = await person("bad@ren.test");
    ok(await rename(owner, u.id, "   "), 400);
    ok(await rename(owner, u.id, "x".repeat(121)), 400);
    ok(await rename(owner, "00000000-0000-4000-8000-000000000000", "Ninguém"), 404);
  });

  test("it needs users:update, and only an admin renames someone with access to Aegis", async () => {
    const target = await person("target@ren.test");
    const staff = await person("staff@ren.test");
    const plain = await person("plain@ren.test");
    await giveAegis(c, staff.id, ["users:read", "users:update"]);
    await giveAegis(c, plain.id, ["users:read"]);
    await giveAegis(c, target.id, ["users:read"]);
    const other = await person("other@ren.test");
    const s = await new Client(c.app).login("staff@ren.test", PASS);
    const p = await new Client(c.app).login("plain@ren.test", PASS);

    ok(await rename(p, other.id, "Nope"), 403);
    ok(await rename(s, other.id, "Pode"));
    ok(await rename(s, target.id, "Não pode"), 403);
    ok(await rename(owner, target.id, "Admin pode"));
  });
});
