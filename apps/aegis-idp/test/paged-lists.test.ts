import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { Client, type Ctx, setup } from "./helpers";

let c: Ctx, owner: Client;
const OWNER = ["owner@falevox.com.br", "owner-password-123"] as const;
const ok = (r: { statusCode: number; body: string }, code = 200) => expect(r.statusCode, r.body).toBe(code);
const f: Record<string, string> = {};

/** every page of a list, following nextCursor; checks each page's size and the total */
async function walk(url: string, limit: number) {
  const seen: string[] = [];
  let cursor: string | null = null;
  let total = -1;
  do {
    const sep = url.includes("?") ? "&" : "?";
    const r = await owner.req("GET", `${url}${sep}limit=${limit}${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ""}`);
    ok(r);
    const p = r.json() as { items: { id: string }[]; nextCursor: string | null; total: number };
    expect(p.items.length).toBeLessThanOrEqual(limit);
    total = p.total;
    seen.push(...p.items.map((i) => i.id));
    cursor = p.nextCursor;
  } while (cursor);
  expect(new Set(seen).size).toBe(seen.length); // no row twice
  expect(seen.length).toBe(total); // none skipped
  return seen;
}

beforeAll(async () => {
  c = await setup();
  owner = await new Client(c.app).login(...OWNER);
  for (let i = 1; i <= 5; i++) ok(await owner.req("POST", "/admin/orgs", { json: { slug: `pg${i}`, name: `Paged ${i}` } }), 201);
  for (let i = 1; i <= 5; i++)
    ok(
      await owner.req("POST", "/admin/apps", { json: { slug: `pga${i}`, name: `Paged App ${i}`, redirectUris: ["http://localhost/cb"] } }),
      201,
    );
  f.org = (await owner.req("GET", "/admin/orgs?q=pg1")).json().items[0].id;
  for (let i = 1; i <= 5; i++) {
    const u = await c.services.users.create({ email: `pm${i}@paged.test`, name: `Paged Member ${i}` });
    await c.services.orgs.addMember(f.org!, u.id, "MEMBER");
  }
  for (let i = 1; i <= 5; i++)
    ok(await owner.req("POST", `/admin/orgs/${f.org}/invitations`, { json: { email: `inv${i}@paged.test`, orgRole: "MEMBER" } }), 201);
});
afterAll(async () => {
  await c.app.close();
});

describe("paged lists: every page once, nothing skipped, search on the server", () => {
  test("orgId keeps one organization in the list and in the total, and never shows one the caller cannot see", async () => {
    const one = (await owner.req("GET", `/admin/orgs?orgId=${f.org}`)).json();
    expect(one.items.map((o: { slug: string }) => o.slug)).toEqual(["pg1"]);
    expect(one.total).toBe(1);
    const u = (await c.services.users.byEmail("pm1@paged.test"))!; // a member of pg1 only
    const other = (await owner.req("GET", "/admin/orgs?q=pg2")).json().items[0].id;
    const page = { limit: 50, sort: "slug", dir: "asc" } as const;
    expect((await c.services.orgs.list(u.id, { ...page, orgId: other })).total).toBe(0);
    expect((await c.services.orgs.list(u.id, { ...page, orgId: f.org })).total).toBe(1);
    expect((await owner.req("GET", "/admin/orgs?orgId=nope")).statusCode).toBe(400);
  });
  test("organizations", async () => {
    expect(await walk("/admin/orgs?q=pg", 2)).toHaveLength(5);
    expect((await owner.req("GET", "/admin/orgs?q=Paged%203")).json().items.map((o: { slug: string }) => o.slug)).toEqual(["pg3"]);
  });
  test("applications", async () => {
    expect(await walk("/admin/apps?q=pga", 2)).toHaveLength(5);
  });
  test("users (newest first)", async () => {
    expect(await walk("/admin/users?q=paged.test", 2)).toHaveLength(5);
  });
  test("members, searched by email or name", async () => {
    expect(await walk(`/admin/orgs/${f.org}/members?q=paged`, 2)).toHaveLength(5);
    expect((await owner.req("GET", `/admin/orgs/${f.org}/members?q=member%204`)).json().total).toBe(1);
  });
  test("members filtered by role, status and app access (with the search and the paging)", async () => {
    const all = (await owner.req("GET", `/admin/orgs/${f.org}/members?q=paged&limit=200`)).json().items as { id: string; email: string }[];
    const pm2 = all.find((m) => m.email === "pm2@paged.test")!;
    const pm3 = all.find((m) => m.email === "pm3@paged.test")!;
    ok(await owner.req("PATCH", `/admin/orgs/${f.org}/members/${pm2.id}`, { json: { orgRole: "ADMIN" } }));
    await c.services.db.orgMember.update({ where: { id: pm3.id }, data: { status: "SUSPENDED" } });
    const app = (await owner.req("GET", "/admin/apps?q=pga2")).json().items[0].id;
    ok(await owner.req("PUT", `/admin/orgs/${f.org}/apps/${app}`));
    await c.services.db.appAccess.create({ data: { orgMemberId: pm3.id, orgId: f.org!, applicationId: app } });
    const total = async (qs: string) => (await owner.req("GET", `/admin/orgs/${f.org}/members?q=paged&${qs}`)).json().total;
    expect(await total("orgRole=ADMIN")).toBe(1);
    expect(await total("orgRole=MEMBER")).toBe(4);
    expect(await total("status=SUSPENDED")).toBe(1);
    expect(await total(`appId=${app}`)).toBe(1);
    expect(await total(`appId=${app}&status=ACTIVE`)).toBe(0);
    expect(await walk(`/admin/orgs/${f.org}/members?orgRole=MEMBER&q=paged`, 2)).toHaveLength(4);
    expect((await owner.req("GET", `/admin/orgs/${f.org}/members?orgRole=BOSS`)).statusCode).toBe(400);
  });
  test("each user comes with the orgs they belong to (id, name, icon)", async () => {
    const u = (await owner.req("GET", "/admin/users?q=pm4@paged")).json().items[0];
    expect(u.orgs).toEqual([{ id: f.org, name: "Paged 1", iconUpdatedAt: null, memberId: expect.any(String), status: "ACTIVE" }]);
  });
  test("invitations", async () => {
    expect(await walk(`/admin/orgs/${f.org}/invitations`, 2)).toHaveLength(5);
  });
  test("numbered pages: offset jumps straight to a page, in the chosen order, with the total", async () => {
    const all = (await owner.req("GET", "/admin/orgs?q=pg&sort=name&dir=asc&limit=200")).json().items.map((o: { slug: string }) => o.slug);
    const p3 = (await owner.req("GET", "/admin/orgs?q=pg&sort=name&dir=asc&limit=2&offset=4")).json();
    expect(p3.items.map((o: { slug: string }) => o.slug)).toEqual(all.slice(4, 6));
    expect(p3.total).toBe(5);
    const m = (await owner.req("GET", `/admin/orgs/${f.org}/members?q=paged&limit=2&offset=2`)).json();
    expect(m.items).toHaveLength(2);
    expect((await owner.req("GET", "/admin/invitations?q=paged.test&limit=2&offset=4")).json().items).toHaveLength(1);
    expect((await owner.req("GET", "/admin/orgs?offset=-1")).statusCode).toBe(400);
  });
  test("a broken or forged cursor is a 400; a limit over 200 too", async () => {
    expect((await owner.req("GET", "/admin/orgs?cursor=bm9wZQ")).statusCode).toBe(400);
    expect((await owner.req("GET", "/admin/orgs?limit=201")).statusCode).toBe(400);
  });
});

describe("sorting and filters on the main lists (keyset paging keeps working in any order)", () => {
  /** every page in the given order: complete, no repeats, and each page continues the order */
  async function ordered(url: string, field: string) {
    const all: Record<string, string>[] = [];
    let cursor: string | null = null;
    do {
      const r = await owner.req("GET", `${url}&limit=2${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ""}`);
      ok(r);
      const p = r.json();
      all.push(...p.items);
      cursor = p.nextCursor;
    } while (cursor);
    return all.map((x) => x[field]!);
  }
  const sortedCopy = (xs: string[], dir: "asc" | "desc") =>
    [...xs].sort((a, b) => (dir === "asc" ? a.localeCompare(b) : b.localeCompare(a)));

  test("users by name, both directions", async () => {
    const up = await ordered("/admin/users?q=paged.test&sort=name&dir=asc", "name");
    expect(up).toHaveLength(5);
    expect(up).toEqual(sortedCopy(up, "asc"));
    const down = await ordered("/admin/users?q=paged.test&sort=name&dir=desc", "name");
    expect(down).toEqual([...up].reverse());
  });
  test("organizations by name desc; applications by created date asc", async () => {
    const orgs = await ordered("/admin/orgs?q=pg&sort=name&dir=desc", "name");
    expect(orgs).toEqual(["Paged 5", "Paged 4", "Paged 3", "Paged 2", "Paged 1"]);
    const apps = await ordered("/admin/apps?q=pga&sort=createdAt&dir=asc", "slug");
    expect(apps).toEqual(["pga1", "pga2", "pga3", "pga4", "pga5"]);
  });
  test("filters: users by status, orgs by status, apps by status; unknown values are a 400", async () => {
    const u = (await owner.req("GET", "/admin/users?q=pm1@paged")).json().items[0];
    await c.services.db.user.update({ where: { id: u.id }, data: { status: "SUSPENDED" } });
    expect((await owner.req("GET", "/admin/users?q=paged.test&status=SUSPENDED")).json().total).toBe(1);
    expect((await owner.req("GET", "/admin/users?q=paged.test&status=PENDING")).json().total).toBe(4); // no password yet
    expect((await owner.req("GET", "/admin/users?q=paged.test&status=ACTIVE")).json().total).toBe(0);
    expect((await owner.req("GET", "/admin/orgs?q=pg&status=SUSPENDED")).json().total).toBe(0);
    expect((await owner.req("GET", "/admin/apps?q=pga&status=ACTIVE")).json().total).toBe(5);
    expect((await owner.req("GET", "/admin/users?sort=password")).statusCode).toBe(400);
    expect((await owner.req("GET", "/admin/users?status=GONE")).statusCode).toBe(400);
  });
});

describe("every organization's invitations, for platform staff", () => {
  test("paged, with the org's name, filtered by state and org; a non-staff session is a 403", async () => {
    const all = await walk("/admin/invitations?q=paged.test", 2);
    expect(all).toHaveLength(5);
    const page = (await owner.req("GET", "/admin/invitations?q=inv1@paged")).json();
    expect(page.items[0].orgName).toBe("Paged 1");
    expect((await owner.req("GET", `/admin/invitations?state=pending&orgId=${f.org}&q=paged.test`)).json().total).toBe(5);
    expect((await owner.req("GET", "/admin/invitations?state=accepted&q=paged.test")).json().total).toBe(0);
    await c.services.db.invitation.updateMany({ where: { email: "inv2@paged.test" }, data: { expiresAt: new Date(Date.now() - 1000) } });
    expect((await owner.req("GET", "/admin/invitations?state=expired&q=paged.test")).json().total).toBe(1);
    expect((await owner.req("GET", "/admin/invitations?state=pending&q=paged.test")).json().total).toBe(4);
    expect((await owner.req("GET", "/admin/invitations?state=lost")).statusCode).toBe(400);
    // the same states on one org's own list
    expect((await owner.req("GET", `/admin/orgs/${f.org}/invitations?state=expired&q=paged.test`)).json().total).toBe(1);
    expect((await owner.req("GET", `/admin/orgs/${f.org}/invitations?state=pending&q=paged.test`)).json().total).toBe(4);
    const u = await c.services.users.create({ email: "notstaff@paged.test", name: "Not Staff" });
    await c.services.credentials.setPassword(u.id, "not-staff-password-1");
    const plain = await new Client(c.app).login("notstaff@paged.test", "not-staff-password-1");
    expect((await plain.req("GET", "/admin/invitations")).statusCode).toBe(403);
  });
});

describe("the apps of an org, for anyone who can see the org", () => {
  test("a plain member gets each entitled app with its name, slug and icon (the catalog is staff-only)", async () => {
    const pga3 = (await owner.req("GET", "/admin/apps?q=pga3")).json().items[0];
    ok(await owner.req("PUT", `/admin/orgs/${f.org}/apps/${pga3.id}`));
    const u = (await owner.req("GET", "/admin/users?q=pm5@paged")).json().items[0];
    await c.services.credentials.setPassword(u.id, "paged-member-pass-5");
    const pm5 = await new Client(c.app).login("pm5@paged.test", "paged-member-pass-5");
    expect((await pm5.req("GET", "/admin/apps")).statusCode).toBe(403);
    const apps = (await pm5.req("GET", `/admin/orgs/${f.org}/apps`)).json();
    expect(apps).toContainEqual({
      id: pga3.id,
      slug: "pga3",
      name: "Paged App 3",
      iconUrl: null,
      provisioning: false,
      managed: false,
      suspendedByApp: false,
    });
  });
});

describe("catalog caps (roles and permissions of one app are read whole, so they are bounded at creation)", () => {
  test("at most 200 roles per app", async () => {
    const app = (await owner.req("GET", "/admin/apps?q=pga1")).json().items[0].id;
    await c.services.db.role.createMany({ data: Array.from({ length: 200 }, (_, i) => ({ applicationId: app, name: `r${i}` })) });
    expect((await owner.req("POST", `/admin/apps/${app}/roles`, { json: { name: "one-too-many" } })).statusCode).toBe(409);
  });
});
