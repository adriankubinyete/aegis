import "./common/root-env"; // first: the rest reads the environment

import { buildApp } from "./app";
import { bootstrap } from "./bootstrap";
import { checkMailer } from "./common/mailer";
import { loadEnv } from "./env";

const env = loadEnv();
const { app, services, mailer } = await buildApp(env);
// a crash outside any request also goes to the log file, then the process ends as it would anyway
for (const ev of ["uncaughtException", "unhandledRejection"] as const)
  process.on(ev, (err: unknown) => {
    app.log.fatal({ ns: "boot", err }, ev);
    process.exit(1);
  });
await bootstrap(services, env, app.log);
// Fastify logs one "Server listening" line per network interface; write a single one instead
services.webhooks.start();
services.maintenance.start();
const level = app.log.level;
app.log.level = "warn";
await app.listen({ port: env.PORT, host: env.HOST });
app.log.level = level;
app.log.info(
  { ns: "boot", host: env.HOST, port: env.PORT, env: env.NODE_ENV, google: services.federation.enabled, redis: !!env.REDIS_URL },
  `listening on :${env.PORT}`,
);
void checkMailer(mailer, app.log);

for (const sig of ["SIGINT", "SIGTERM"] as const) process.on(sig, () => app.close().then(() => process.exit(0)));
