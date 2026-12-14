// Spike 1: Fastify + Prisma (pg adapter) running on Bun, from TS source.
// Run: bun run spikes/01-fastify-prisma-bun.ts   (needs DATABASE_URL, e.g. the dev compose DB)
import Fastify from "fastify";
import { createDb } from "../src/database";

const url = process.env.DATABASE_URL ?? "postgresql://aegis:aegis@localhost:5433/aegis";
const { db, close } = createDb(url);
const app = Fastify();
app.get("/users/count", async () => ({ users: await db.user.count() }));
app.post("/tx", async () =>
  db.$transaction(async (tx) => {
    const n = await tx.auditEvent.count();
    return { auditEvents: n, serverVersion: (await tx.$queryRaw<{ v: string }[]>`SELECT version() AS v`)[0]!.v.slice(0, 30) };
  }),
);
await app.listen({ port: 0 });
const base = `http://127.0.0.1:${(app.server.address() as { port: number }).port}`;
const t = performance.now();
const results = await Promise.all(Array.from({ length: 200 }, () => fetch(`${base}/users/count`).then((r) => r.status)));
const tx = await (await fetch(`${base}/tx`, { method: "POST" })).json();
console.log({
  bun: Bun.version,
  requests: results.length,
  allOk: results.every((s) => s === 200),
  ms: Math.round(performance.now() - t),
  tx,
});
if (!results.every((s) => s === 200)) process.exit(1);
await app.close();
await close();
