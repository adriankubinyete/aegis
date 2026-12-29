// Does a backup restore, and does the key open it? `bun run backup:check <file>` (docs/operations.md, "Backup and restore").
// Restores the file in a PostgreSQL container of its own, in memory, removed at the end. It never touches another
// database, and never starts Aegis on the copy: that would send the webhooks waiting in it to the real applications.
import { randomBytes } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { basename, resolve } from "node:path";
import { importJWK } from "jose";
import { sealer } from "../src/common/seal";
import { createDb } from "../src/database";

const IMAGE = "postgres:17-alpine"; // as in docker-compose.yml: an older pg_restore cannot read a newer dump
const stop = (message: string): never => {
  console.error(`\n${message}`);
  process.exit(1);
};

const arg = process.argv[2] ?? stop("Usage: bun run backup:check <file>");
// `bun run --cwd` changes the directory: a relative path is from where the command was typed
const file =
  [resolve(process.env.INIT_CWD ?? process.env.OLDPWD ?? ".", arg), resolve(arg)].find(existsSync) ?? stop(`No such file: ${arg}`);
// not KEY_ENCRYPTION_KEY: in this repository that is the development key, from .env
const key = process.env.BACKUP_KEY ?? stop("Set BACKUP_KEY to the KEY_ENCRYPTION_KEY of the Aegis this backup came from.");
if (Buffer.from(key, "base64").length !== 32) stop("BACKUP_KEY is not a KEY_ENCRYPTION_KEY (32 bytes in base64).");

const raw = readFileSync(file);
const unzip = () => {
  try {
    return Bun.gunzipSync(raw);
  } catch {
    return stop("The file is cut or damaged: it does not unzip.");
  }
};
const dump = raw[0] === 0x1f && raw[1] === 0x8b ? unzip() : raw;
if (Buffer.from(dump.subarray(0, 5)).toString() !== "PGDMP")
  stop("Not a pg_dump file (-Fc). If its name ends in .bin, Dokploy encrypted it: only Dokploy, or rclone with that key, opens it.");

const name = `aegis-backup-check-${process.pid}`;
const password = randomBytes(24).toString("hex");
const docker = (args: string[], stdin?: Uint8Array) => {
  const r = Bun.spawnSync(["docker", ...args], {
    env: { ...process.env, POSTGRES_PASSWORD: password },
    stdin: stdin ?? "ignore",
    stdout: "pipe",
    stderr: "pipe",
  });
  return { ok: r.exitCode === 0, out: r.stdout.toString().trim(), err: r.stderr.toString().trim() };
};
const remove = () => docker(["rm", "-f", name]);
process.on("exit", remove);
for (const s of ["SIGINT", "SIGTERM"] as const) process.on(s, () => process.exit(1));

console.log(`Checking ${basename(file)} (${(raw.length / 1024).toFixed(0)} KB)`);
const data = "/var/lib/postgresql/data";
const env = ["-e", "POSTGRES_USER=aegis", "-e", "POSTGRES_PASSWORD", "-e", "POSTGRES_DB=aegis"]; // the password's value goes by the environment
const up = docker(["run", "-d", "--rm", "--name", name, "--tmpfs", data, "-p", "127.0.0.1::5432", ...env, IMAGE]);
if (!up.ok) stop(`Could not start PostgreSQL. Is Docker running?\n${up.err}`);
// by TCP: the image's first start answers on the socket before it is ready
for (let i = 0; !docker(["exec", name, "pg_isready", "-h", "127.0.0.1", "-U", "aegis"]).ok; i++) {
  if (i > 60) stop("PostgreSQL did not start in 30 s.");
  await Bun.sleep(500);
}

const restored = docker(["exec", "-i", name, "pg_restore", "-U", "aegis", "-d", "aegis", "--no-owner", "--exit-on-error"], dump);
if (!restored.ok) stop(`The file does not restore:\n${restored.err}`);
console.log("ok  restores in an empty database");

const url = `postgresql://aegis:${password}@${docker(["port", name, "5432/tcp"]).out.split("\n")[0]}/aegis`;
const migrated = Bun.spawnSync([process.execPath, "x", "prisma", "migrate", "deploy"], {
  cwd: resolve(import.meta.dir, ".."),
  env: { ...process.env, DATABASE_URL: url },
  stdout: "pipe",
  stderr: "pipe",
});
if (migrated.exitCode !== 0)
  stop(`This version of Aegis cannot use it (a backup of a newer version?):\n${migrated.stderr}${migrated.stdout}`);
console.log("ok  this version's migrations run on it");

const { db, close } = createDb(url);
const { unseal } = sealer(key);
const signing = await db.signingKey.findFirst({ where: { retiredAt: null } });
if (!signing) stop("There is no active signing key in it: this is not the database of an Aegis in use.");
try {
  await importJWK(JSON.parse(await unseal(signing!.privateJwkEnc)), "RS256");
} catch {
  stop("BACKUP_KEY does not open this backup. With this key nobody could sign in to an application.");
}
const sealed = [
  ...(await db.totpCredential.findMany({ select: { secretEnc: true } })).map((t) => t.secretEnc),
  ...(await db.webhookEndpoint.findMany({ select: { secret: true } })).map((w) => w.secret),
];
const closed = (await Promise.allSettled(sealed.map(unseal))).filter((r) => r.status === "rejected").length;
if (closed) stop(`BACKUP_KEY opens the signing key, but not ${closed} of the ${sealed.length} other secrets.`);
console.log(`ok  the key opens it (signing key and ${sealed.length} other secrets)`);

const [users, orgs, apps, last] = await Promise.all([
  db.user.count(),
  db.organization.count(),
  db.application.count(),
  db.auditEvent.findFirst({ orderBy: { at: "desc" }, select: { at: true } }),
]);
await close();
if (!users) stop("It has no user.");
console.log(`\n${users} users, ${orgs} organizations, ${apps} applications`);
console.log(`Last event: ${last ? last.at.toLocaleString("pt-BR") : "none"} (what happened after it is not in this backup)`);
