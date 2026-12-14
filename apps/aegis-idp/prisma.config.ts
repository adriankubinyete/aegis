import { existsSync } from "node:fs";
import { join } from "node:path";
import { defineConfig } from "prisma/config";

// Prisma 7 no longer reads .env, and `bun run` from the repo root loads the root's .env, not this one.
// Variables already set (Docker, Dokploy, CI) win: loadEnvFile never overrides them.
const envFile = join(process.cwd(), ".env");
if (existsSync(envFile)) process.loadEnvFile(envFile);

export default defineConfig({
  schema: "prisma/schema.prisma",
  datasource: { url: process.env.DATABASE_URL ?? "" },
});
