import { loadEnv } from "./env";
import { buildApp } from "./app";
import { bootstrap } from "./bootstrap";

const env = loadEnv();
const { app, services } = await buildApp(env);
await bootstrap(services, env, app.log);
await app.listen({ port: env.PORT, host: env.HOST });

for (const sig of ["SIGINT", "SIGTERM"] as const) process.on(sig, () => app.close().then(() => process.exit(0)));
