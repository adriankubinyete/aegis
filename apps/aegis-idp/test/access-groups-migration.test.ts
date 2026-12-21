import "../src/common/root-env"; // first: the rest reads the environment

import { afterAll, beforeEach, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { Pool } from "pg";

// The migration that takes the Aegis organization and application away, over data as production has it.
const ADMIN_URL = process.env.TEST_ADMIN_DATABASE_URL ?? "postgresql://aegis:aegis@localhost:5433/postgres";
const DB = "aegis_test_migration";
const sql = (name: string) => readFileSync(new URL(`../prisma/migrations/${name}/migration.sql`, import.meta.url), "utf8");
const admin = new Pool({ connectionString: ADMIN_URL });
let db: Pool;

beforeEach(async () => {
  await db?.end();
  await admin.query(`DROP DATABASE IF EXISTS ${DB} WITH (FORCE)`);
  await admin.query(`CREATE DATABASE ${DB}`);
  db = new Pool({ connectionString: ADMIN_URL.replace(/\/postgres$/, `/${DB}`), max: 1 });
  await db.query(sql("20261217100000_init"));
  await db.query(sql("20261217110000_user_last_seen"));
});
afterAll(async () => {
  await db?.end();
  await admin.query(`DROP DATABASE IF EXISTS ${DB} WITH (FORCE)`);
  await admin.end();
});

const id = async (q: string, v: unknown[] = []) => (await db.query(q, v)).rows[0].id as string;
const user = (email: string) => id(`INSERT INTO "User" ("id","email","name") VALUES (gen_random_uuid(),$1,$1) RETURNING "id"`, [email]);
const org = (slug: string, kind = "CLIENT") =>
  id(`INSERT INTO "Organization" ("id","slug","name","kind") VALUES (gen_random_uuid(),$1,$1,$2::"OrgKind") RETURNING "id"`, [slug, kind]);
const app = (slug: string, system = false) =>
  id(`INSERT INTO "Application" ("id","slug","name","clientId","system") VALUES (gen_random_uuid(),$1,$1,$1,$2) RETURNING "id"`, [
    slug,
    system,
  ]);
const member = (o: string, u: string, role: string, status = "ACTIVE") =>
  id(
    `INSERT INTO "OrgMember" ("id","orgId","userId","orgRole","status") VALUES (gen_random_uuid(),$1,$2,$3::"OrgRole",$4::"Status") RETURNING "id"`,
    [o, u, role, status],
  );
const entitle = (o: string, a: string) => db.query(`INSERT INTO "OrgApplication" ("orgId","applicationId") VALUES ($1,$2)`, [o, a]);
async function role(a: string, name: string, key: string | null, perms: string[]) {
  const r = await id(`INSERT INTO "Role" ("id","applicationId","name","systemKey") VALUES (gen_random_uuid(),$1,$2,$3) RETURNING "id"`, [
    a,
    name,
    key,
  ]);
  for (const k of perms) {
    const [resource, action] = k.split(":");
    const p = await id(
      `INSERT INTO "Permission" ("id","applicationId","resource","action") VALUES (gen_random_uuid(),$1,$2,$3)
       ON CONFLICT ("applicationId","resource","action") DO UPDATE SET "action" = EXCLUDED."action" RETURNING "id"`,
      [a, resource, action],
    );
    await db.query(`INSERT INTO "RolePermission" ("roleId","permissionId","applicationId") VALUES ($1,$2,$3)`, [r, p, a]);
  }
  return r;
}
const access = (m: string, o: string, a: string, suspended = false) =>
  id(
    `INSERT INTO "AppAccess" ("id","orgMemberId","orgId","applicationId","suspendedAt") VALUES (gen_random_uuid(),$1,$2,$3,$4) RETURNING "id"`,
    [m, o, a, suspended ? new Date() : null],
  );

async function production() {
  const aegis = await app("aegis", true);
  const helpdesk = await app("helpdesk");
  const platform = await org("aegis", "PLATFORM");
  const acme = await org("acme");
  for (const o of [platform, acme]) await entitle(o, aegis);
  await entitle(acme, helpdesk);
  await role(aegis, "Dono", "OWNER", ["members:read", "orgs:update"]);
  // edited: an ADMIN also reads the audit; a platform permission in it never counted in a company
  await role(aegis, "Administrador", "ADMIN", ["members:read", "audit:read", "orgs:create"]);
  await role(aegis, "Membro", "MEMBER", ["members:read"]);
  await role(aegis, "Equipe da plataforma", "STAFF", ["users:read", "orgs:create"]); // edited down
  const extra = await role(aegis, "auditor", null, ["audit:read"]);
  const [root, staff, plain, gone, client] = [
    await user("root"),
    await user("staff@x.test"),
    await user("plain@x.test"),
    await user("gone@x.test"),
    await user("client@x.test"),
  ];
  await member(platform, root, "OWNER");
  await member(platform, staff, "ADMIN");
  await member(platform, plain, "MEMBER");
  await member(platform, gone, "OWNER", "SUSPENDED");
  const m = await member(acme, client, "MEMBER");
  const a = await access(m, acme, aegis);
  await db.query(`INSERT INTO "AppAccessRole" ("appAccessId","roleId","applicationId") VALUES ($1,$2,$3)`, [a, extra, aegis]);
  await access(m, acme, helpdesk, true);
  return { platform, acme, helpdesk, root, staff, client, m };
}
const migrate = () => db.query(`BEGIN; ${sql("20261219120000_access_groups")} COMMIT;`);
const rows = async (q: string) => (await db.query(q)).rows;

test("owners become admins, staff a group, the roles of companies stay as edited; the Aegis org and app go", async () => {
  const f = await production();
  await migrate();
  expect(await rows(`SELECT u."email", m."admin" FROM "AegisMember" m JOIN "User" u ON u."id" = m."userId" ORDER BY 1`)).toEqual([
    { email: "root", admin: true },
    { email: "staff@x.test", admin: false },
  ]);
  expect(await rows(`SELECT g."name", g."permissions" FROM "AegisGroup" g`)).toEqual([
    { name: "Equipe da plataforma", permissions: ["orgs:create", "users:read"] },
  ]);
  expect(await rows(`SELECT "userId" FROM "AegisGroupMember"`)).toEqual([{ userId: f.staff }]);
  expect(await rows(`SELECT "role"::text, "permissions" FROM "CompanyRole" c ORDER BY c."role"`)).toEqual([
    { role: "OWNER", permissions: ["members:read", "orgs:update"] },
    { role: "ADMIN", permissions: ["audit:read", "members:read"] },
    { role: "MEMBER", permissions: ["members:read"] },
  ]);
  expect(await rows(`SELECT "slug" FROM "Organization"`)).toEqual([{ slug: "acme" }]);
  expect(await rows(`SELECT "slug" FROM "Application"`)).toEqual([{ slug: "helpdesk" }]);
  // the company keeps its people, their access and what the application suspended
  expect(await rows(`SELECT "applicationId" FROM "AppAccess"`)).toEqual([{ applicationId: f.helpdesk }]);
  expect(await rows(`SELECT "orgMemberId", "applicationId" FROM "AppSuspension"`)).toEqual([
    { orgMemberId: f.m, applicationId: f.helpdesk },
  ]);
  expect(await rows(`SELECT count(*)::int AS n FROM "User"`)).toEqual([{ n: 5 }]);
});

test("a platform org that uses another application stays, as an ordinary company", async () => {
  const f = await production();
  await entitle(f.platform, f.helpdesk);
  await migrate();
  expect(await rows(`SELECT "slug" FROM "Organization" ORDER BY 1`)).toEqual([{ slug: "acme" }, { slug: "aegis" }]);
  expect(await rows(`SELECT count(*)::int AS n FROM "OrgMember" WHERE "orgId" = '${f.platform}'`)).toEqual([{ n: 4 }]);
});

test("it stops with nothing changed when Aegis would have no admin", async () => {
  const f = await production();
  await db.query(`UPDATE "OrgMember" SET "status" = 'SUSPENDED' WHERE "userId" = $1`, [f.root]);
  await expect(migrate()).rejects.toThrow("without an admin");
  await db.query("ROLLBACK");
  expect(await rows(`SELECT count(*)::int AS n FROM "Organization" WHERE "kind" = 'PLATFORM'`)).toEqual([{ n: 1 }]);
});

test("an empty database (first deploy) migrates", async () => {
  await migrate();
  expect(await rows(`SELECT count(*)::int AS n FROM "AegisMember"`)).toEqual([{ n: 0 }]);
});
