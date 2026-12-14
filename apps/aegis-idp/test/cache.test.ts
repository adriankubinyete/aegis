import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { cached, memoryCache } from "../src/common/cache";
import { Client, type Ctx, setup } from "./helpers";

let c: Ctx, owner: Client;
const ok = (r: { statusCode: number; body: string }, code = 200) => expect(r.statusCode, r.body).toBe(code);

beforeAll(async () => {
  c = await setup();
  owner = await new Client(c.app).login("owner@falevox.com.br", "owner-password-123");
});
afterAll(async () => {
  await c.app.close();
});

describe("read cache", () => {
  test("values round-trip as JSON with Dates; null and false are not stored unless asked", async () => {
    const m = memoryCache();
    const at = new Date("2026-12-14T10:00:00Z");
    await m.set("k", { at, n: [1, { at }] });
    const v = (await m.get<{ at: Date; n: [number, { at: Date }] }>("k"))!;
    expect(v.at).toBeInstanceOf(Date);
    expect(v.n[1].at.getTime()).toBe(at.getTime());
    let loads = 0;
    const load = async () => (loads++, null);
    await cached(m, "none", load);
    await cached(m, "none", load);
    expect(loads).toBe(2);
    await cached(m, "kept", async () => (loads++, false), { keepEmpty: true });
    expect(await cached(m, "kept", async () => (loads++, true), { keepEmpty: true })).toBe(false);
    expect(loads).toBe(3);
  });

  test("the app is served from the cache, and rotateSecret makes the old secret fail at once", async () => {
    const a = await owner.req("POST", "/admin/apps", {
      json: { slug: "cacheapp", name: "Cache", redirectUris: ["http://localhost:4000/cb"], confidential: true },
    });
    ok(a, 201);
    const { clientId, id } = a.json();
    const oldSecret = a.json().clientSecret;
    const first = (await c.services.apps.getByClientId(clientId))!;
    const hit = await c.cache.get<typeof first>(`apps:client:${clientId}`);
    expect(hit?.id).toBe(id);
    expect(hit?.createdAt).toBeInstanceOf(Date);
    await expect(c.services.oidc.authenticateClient(null, { client_id: clientId, client_secret: oldSecret })).resolves.toBeTruthy();

    const r = await owner.req("POST", `/admin/apps/${id}/rotate-secret`);
    ok(r);
    await expect(c.services.oidc.authenticateClient(null, { client_id: clientId, client_secret: oldSecret })).rejects.toThrow();
    await expect(
      c.services.oidc.authenticateClient(null, { client_id: clientId, client_secret: r.json().clientSecret }),
    ).resolves.toBeTruthy();

    ok(await owner.req("PATCH", `/admin/apps/${id}`, { json: { name: "Renamed" } }));
    expect((await c.services.apps.getById(id))!.name).toBe("Renamed");
  });

  test("losing the platform role counts at once (gate checks are cached)", async () => {
    const u = await c.services.users.create({ email: "demote@cache.test", name: "demote" });
    const platform = (await c.services.db.organization.findFirst({ where: { kind: "PLATFORM" } }))!;
    expect(await c.services.orgs.isStaff(u.id)).toBe(false); // "no" is never cached
    const m = await c.services.orgs.addMember(platform.id, u.id, "ADMIN");
    expect(await c.services.orgs.isStaff(u.id)).toBe(true);
    expect(await c.cache.get(`orgs:platform-role:${u.id}`)).toBe("ADMIN");
    ok(await owner.req("PATCH", `/admin/orgs/${platform.id}/members/${m.id}`, { json: { orgRole: "MEMBER" } }));
    expect(await c.services.orgs.isStaff(u.id)).toBe(false);
    expect(await c.services.orgs.isPlatformMember(u.id)).toBe(true);
    ok(await owner.req("DELETE", `/admin/orgs/${platform.id}/members/${m.id}`));
    expect(await c.services.orgs.isPlatformMember(u.id)).toBe(false);
  });
});
