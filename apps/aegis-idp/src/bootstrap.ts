import type { Services } from "./app";
import { AEGIS_SLUG } from "./authorization";
import type { Env } from "./env";

/** Idempotent first-run setup: signing key, the PLATFORM org (Aegis), and the first owner if SEED_* is set. */
export async function bootstrap(s: Services, env: Env, log: { info: (o: object, m: string) => void }) {
  await s.oidc.ensureSigningKey();
  const platform = await s.orgs.ensurePlatform({ slug: "aegis", name: "Aegis" });
  // Aegis is an application of itself: its permissions decide what each person may do in the console
  const aegis = await s.apps.ensureSystem({ slug: AEGIS_SLUG, name: "Aegis" });
  await s.authz.ensureSystemCatalog(aegis.id);
  await s.orgs.entitleAll(aegis.id);
  // the Aegis logo on the Aegis app and the platform org, unless someone already set a picture
  const logo = Buffer.from(await Bun.file(new URL("./assets/aegis-icon.png", import.meta.url)).arrayBuffer());
  await s.apps.ensureIcon(aegis.id, logo);
  await s.orgs.ensureIcon(platform.id, logo);
  if (env.SEED_OWNER_LOGIN && env.SEED_OWNER_PASSWORD) {
    let u = await s.users.byEmail(env.SEED_OWNER_LOGIN);
    if (!u) {
      u = await s.users.create({ email: env.SEED_OWNER_LOGIN, name: "Platform Owner" });
      await s.credentials.setPassword(u.id, env.SEED_OWNER_PASSWORD);
      log.info({ ns: "boot", email: u.email }, "seeded platform owner");
    }
    if (!(await s.orgs.getMember(platform.id, u.id))) await s.orgs.addMember(platform.id, u.id, "OWNER");
  }
}
