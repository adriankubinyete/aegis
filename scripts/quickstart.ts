// One command from the repo root: `bun quickstart`. Safe to run again: every step skips what is already done.
// 1. .env from .env.example (random KEY_ENCRYPTION_KEY, METRICS_TOKEN and SEED_OWNER_PASSWORD), never overwritten
// 2. migrations  3. demo data (skipped if present)  4. bun dev (IdP + console)
import { randomBytes } from "node:crypto";
import { existsSync, renameSync } from "node:fs";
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

let created: string | null = null;
// it used to live in the app's directory, where Bun would still read it and it would win over this one
if (existsSync(`${idp}.env`) && !existsSync(`${root}.env`)) renameSync(`${idp}.env`, `${root}.env`);
if (existsSync(`${root}.env`)) console.log("1/4 .env exists: kept");
else {
  // 32 letters and digits: about 190 bits, and a double click selects it whole
  const password = randomBytes(64)
    .toString("base64")
    .replace(/[^A-Za-z0-9]/g, "")
    .slice(0, 32);
  created = password;
  const example = await Bun.file(`${root}.env.example`).text();
  await Bun.write(
    `${root}.env`,
    example
      .replace(/^KEY_ENCRYPTION_KEY=.*$/m, `KEY_ENCRYPTION_KEY=${randomBytes(32).toString("base64")}`)
      .replace(/^METRICS_TOKEN=.*$/m, `METRICS_TOKEN=${randomBytes(24).toString("base64url")}`)
      .replace(/^SEED_OWNER_PASSWORD=.*$/m, `SEED_OWNER_PASSWORD=${password}`),
  );
  console.log("1/4 created .env (check DATABASE_URL)");
}
const noDb = "Is PostgreSQL running, and is DATABASE_URL in .env right? (docker compose -f docker-compose.dev.yml up -d)";
console.log("2/4 migrations");
run([process.execPath, "x", "prisma", "migrate", "deploy"], idp, noDb);
console.log("3/4 demo data");
run([process.execPath, "scripts/seed.ts"], idp, noDb);
console.log(
  created
    ? `\n  Sign in with   root\n  Password       ${created}\n\n  It is in .env too. A database that already had root keeps its old password.\n`
    : "\n  Sign in with SEED_OWNER_LOGIN and SEED_OWNER_PASSWORD, from .env\n",
);
console.log("4/4 IdP http://localhost:3000 + console http://localhost:5173 (Ctrl+C to stop)\n");
const dev = Bun.spawn([process.execPath, "run", "dev"], { cwd: root, stdout: "inherit", stderr: "inherit", stdin: "inherit" });
process.exit(await dev.exited);
