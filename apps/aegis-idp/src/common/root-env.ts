// Loads the repo's one .env, at its root, for whatever runs inside apps/aegis-idp (Bun and Prisma only look in their own
// directory). Import it before anything that reads process.env. What is already set (Docker, Dokploy, CI) wins.
import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { parseEnv } from "node:util";

const file = fileURLToPath(new URL("../../../../.env", import.meta.url));
// not process.loadEnvFile: Bun 1.3 does not have it
if (existsSync(file)) for (const [k, v] of Object.entries(parseEnv(readFileSync(file, "utf8")))) process.env[k] ??= v;
