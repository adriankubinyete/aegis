// Registers examples/demo-sofon in the development database (called by `bun run demo`; safe to run again): the app with
// its brand, roles, /v1 and webhook, one company and one person who can do everything in it. Writes its .env.
import "../src/common/root-env"; // first: the rest reads the environment

import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { buildApp } from "../src/app";
import { bootstrap } from "../src/bootstrap";
import { loadEnv } from "../src/env";

const env = loadEnv();
if (env.NODE_ENV === "production") throw new Error("the demo is for development only");
const ORIGIN = "http://localhost:4100";
const ANA = { email: "ana@sofon.test", name: "Ana", password: "ana-password-123" };
const file = fileURLToPath(new URL("../../../examples/demo-sofon/.env", import.meta.url));

const { app, services: s } = await buildApp({ ...env, CONSOLE_LOG_LEVEL: "warn", LOG_FILE: false });
await bootstrap(s, env, app.log);

const found = (await s.apps.list({ limit: 200, q: "sofon-demo", sort: "slug", dir: "asc" })).items.find((a) => a.slug === "sofon-demo");
let sofon = found;
let secret: string | null = null;
if (!sofon) {
  const made = await s.apps.create({
    slug: "sofon-demo",
    name: "Sofon",
    confidential: true,
    redirectUris: [`${ORIGIN}/callback`],
    postLogoutRedirectUris: [`${ORIGIN}/`],
    requireMfa: false,
  });
  secret = made.clientSecret;
  sofon = await s.apps.update(made.app.id, { provisioning: true, brandColor: "#f97316" });
  await s.db.role.createMany({ data: ["master", "admin", "agente"].map((name) => ({ applicationId: made.app.id, name })) });
}
const { org } = await s.provisioning.createOrg(sofon, { name: "Sofon Demo", external_ref: "demo" });
const ana = await s.provisioning.addMember(sofon, org.id, { email: ANA.email, name: ANA.name, roles: ["master"] });
if (ana.status === "created") await s.credentials.setPassword(ana.member.user_id, ANA.password);

// the secrets are shown once: without the file from an earlier run, new ones replace them
if (!found || !existsSync(file)) {
  secret ??= (await s.apps.rotateSecret(sofon.id)).clientSecret;
  const hook = (await s.webhooks.setUrl(sofon.id, `${ORIGIN}/webhooks/aegis`)).secret ?? (await s.webhooks.rotateSecret(sofon.id));
  const lines = { AEGIS_ISSUER: env.ISSUER, AEGIS_CLIENT_ID: sofon.clientId, AEGIS_CLIENT_SECRET: secret, AEGIS_WEBHOOK_SECRET: hook };
  await Bun.write(
    file,
    `${Object.entries(lines)
      .map(([k, v]) => `${k}=${v}`)
      .join("\n")}\n`,
  );
}
await app.close();
console.log(`Entre em ${ORIGIN} com ${ANA.email} / ${ANA.password}`);
