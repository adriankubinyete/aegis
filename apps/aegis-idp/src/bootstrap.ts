import type { Services } from "./app";
import type { Env } from "./env";

/** Idempotent first-run setup: signing key, what each role may do in its company, and the first account if SEED_* is set. */
export async function bootstrap(s: Services, env: Env, log: { info: (o: object, m: string) => void }) {
  await s.oidc.ensureSigningKey();
  await s.aegisPerms.ensureCompanyRoles();
  if (env.SEED_OWNER_LOGIN && env.SEED_OWNER_PASSWORD) {
    let u = await s.users.byEmail(env.SEED_OWNER_LOGIN);
    if (!u) {
      u = await s.users.create({ email: env.SEED_OWNER_LOGIN, name: "Platform Owner" });
      await s.credentials.setPassword(u.id, env.SEED_OWNER_PASSWORD);
      log.info({ ns: "boot", email: u.email }, "seeded first admin");
    }
    await s.aegisPerms.ensureAdmin(u.id); // the way back in, whatever happened to everyone else's access
  }
}
