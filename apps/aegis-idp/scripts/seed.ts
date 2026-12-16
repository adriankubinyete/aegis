// Demo data for development: `bun run db:seed` (idempotent: does nothing if the "demo" org exists).
// Creates the platform owner (SEED_OWNER_* from .env), an org, the demo-app-a application with a role and a
// permission, and a member with access. Never run against production.
import "../src/common/root-env"; // first: the rest reads the environment

import { buildApp } from "../src/app";
import { bootstrap } from "../src/bootstrap";
import { loadEnv } from "../src/env";

const env = loadEnv();
if (env.NODE_ENV === "production") throw new Error("db:seed is for development only");
if (!env.SEED_OWNER_LOGIN || !env.SEED_OWNER_PASSWORD) throw new Error("set SEED_OWNER_LOGIN and SEED_OWNER_PASSWORD in .env");

const { app, services: s } = await buildApp({ ...env, CONSOLE_LOG_LEVEL: "warn", LOG_FILE: false });
await bootstrap(s, env, app.log);
const owner = (await s.users.byEmail(env.SEED_OWNER_LOGIN))!;
const MEMBER = { email: "jane@demo.test", password: "jane-password-123" };

const existing = (await s.orgs.list(owner.id, { limit: 200, q: "demo", sort: "slug", dir: "asc" })).items.find((o) => o.slug === "demo");
if (existing) {
  console.log("demo data already there: nothing to do (bun run db:reset starts over)");
} else {
  const { app: demoApp } = await s.apps.create({
    slug: "demo-a",
    name: "Demo A",
    confidential: false,
    redirectUris: ["http://localhost:4000/callback"],
    postLogoutRedirectUris: ["http://localhost:4000/"],
    requireMfa: false,
  });
  const role = await s.authz.createRole(owner.id, demoApp.id, { name: "reader", delegable: true });
  const perm = await s.authz.createPermission(owner.id, demoApp.id, { resource: "items", action: "read" });
  await s.authz.setRolePermission(owner.id, role.id, perm.id, true);

  const org = await s.orgs.create(owner.id, { slug: "demo", name: "Demo Ltda" });
  await s.orgs.setEntitlement(owner.id, org.id, demoApp.id, true);
  const jane = await s.users.create({ email: MEMBER.email, name: "Jane Demo" });
  await s.credentials.setPassword(jane.id, MEMBER.password);
  const m = await s.orgs.addMember(org.id, jane.id, "MEMBER");
  await s.authz.setAccess(owner.id, org.id, m.id, demoApp.id, [role.id]);

  console.log(`
demo data created
  console     http://localhost:3000/console/   ${env.SEED_OWNER_LOGIN} / (SEED_OWNER_PASSWORD)
  member      ${MEMBER.email} / ${MEMBER.password}   (org "demo", role "reader" in demo-a)
  demo app    AEGIS_CLIENT_ID=${demoApp.clientId} bun examples/demo-app-a/server.ts   -> http://localhost:4000
`);
}
await app.close();
