// One command from the repo root: `bun quickstart`. Safe to run again: every step skips what is already done.
// 1. apps/aegis-idp/.env from .env.example (random KEY_ENCRYPTION_KEY and METRICS_TOKEN), never overwritten
// 2. migrations  3. demo data (skipped if present)  4. bun dev (IdP + console)
import { randomBytes } from "node:crypto";
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../", import.meta.url));
const idp = `${root}apps/aegis-idp/`;
const run = (cmd: string[], cwd: string, hint: string) => {
  const r = Bun.spawnSync(cmd, { cwd, stdout: "inherit", stderr: "inherit" });
  if (r.exitCode !== 0) {
    console.error(`\n${hint}`);
    process.exit(1);
  }
};

if (existsSync(`${idp}.env`)) console.log("1/4 apps/aegis-idp/.env exists: kept");
else {
  const example = await Bun.file(`${idp}.env.example`).text();
  await Bun.write(
    `${idp}.env`,
    example
      .replace(/^KEY_ENCRYPTION_KEY=.*$/m, `KEY_ENCRYPTION_KEY=${randomBytes(32).toString("base64")}`)
      .replace(/^METRICS_TOKEN=.*$/m, `METRICS_TOKEN=${randomBytes(24).toString("base64url")}`),
  );
  console.log("1/4 created apps/aegis-idp/.env (check DATABASE_URL and SEED_OWNER_*)");
}
const noDb = "Is PostgreSQL running, and is DATABASE_URL in apps/aegis-idp/.env right? (docker compose -f docker-compose.dev.yml up -d)";
console.log("2/4 migrations");
run([process.execPath, "x", "prisma", "migrate", "deploy"], idp, noDb);
console.log("3/4 demo data");
run([process.execPath, "scripts/seed.ts"], idp, noDb);
console.log("4/4 IdP http://localhost:3000 + console http://localhost:5173 (Ctrl+C to stop)\n");
const dev = Bun.spawn([process.execPath, "run", "dev"], { cwd: root, stdout: "inherit", stderr: "inherit", stdin: "inherit" });
process.exit(await dev.exited);
