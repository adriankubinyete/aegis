import type { Services } from "./app";
import type { Env } from "./env";

/** Idempotent first-run setup: signing key, the PLATFORM org (Falevox), and the first owner if SEED_* is set. */
export async function bootstrap(s: Services, env: Env, log: { info: (o: object, m: string) => void }) {
  await s.oidc.ensureSigningKey();
  const platform = await s.orgs.ensurePlatform({ slug: "falevox", name: "Falevox" });
  if (env.SEED_OWNER_EMAIL && env.SEED_OWNER_PASSWORD) {
    let u = await s.users.byEmail(env.SEED_OWNER_EMAIL);
    if (!u) {
      u = await s.users.create({ email: env.SEED_OWNER_EMAIL, name: "Platform Owner" });
      await s.credentials.setPassword(u.id, env.SEED_OWNER_PASSWORD);
      log.info({ ns: "boot", email: u.email }, "seeded platform owner");
    }
    if (!(await s.orgs.getMember(platform.id, u.id))) await s.orgs.addMember(platform.id, u.id, "OWNER");
  }
}
