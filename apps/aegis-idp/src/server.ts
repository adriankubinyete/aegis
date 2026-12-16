import { buildApp } from "./app";
import { bootstrap } from "./bootstrap";
import { loadEnv } from "./env";

const env = loadEnv();
const { app, services } = await buildApp(env);
await bootstrap(services, env, app.log);
// Fastify logs one "Server listening" line per network interface; write a single one instead
services.webhooks.start();
services.maintenance.start();
const level = app.log.level;
app.log.level = "warn";
await app.listen({ port: env.PORT, host: env.HOST });
app.log.level = level;
app.log.info({ ns: "boot", host: env.HOST, port: env.PORT, env: env.NODE_ENV }, `listening on :${env.PORT}`);

for (const sig of ["SIGINT", "SIGTERM"] as const) process.on(sig, () => app.close().then(() => process.exit(0)));
