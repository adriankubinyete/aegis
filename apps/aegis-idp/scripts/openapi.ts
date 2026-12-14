// Prints the full OpenAPI document (admin + integration paths) as JSON. Needs no database.
import { buildApp } from "../src/app";
import { docSpecs } from "../src/common/docs";
import { loadEnv } from "../src/env";

const env = loadEnv({
  NODE_ENV: "test",
  LOG_LEVEL: "silent",
  CONSOLE_LOG_LEVEL: "silent", // stdout is the JSON document
  LOG_FILE: "false",
  DATABASE_URL: "postgresql://none:none@localhost:1/none",
  KEY_ENCRYPTION_KEY: Buffer.alloc(32).toString("base64"),
  METRICS_TOKEN: "x".repeat(16),
});
const { app } = await buildApp(env);
await app.ready();
const { full } = docSpecs(app);
process.stdout.write(`${JSON.stringify(full, null, 2)}\n`);
await app.close();
process.exit(0); // the pg pool is lazy but keeps handles open
