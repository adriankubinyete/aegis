import { afterAll, beforeAll, expect, test } from "bun:test";
import { randomUUID } from "node:crypto";
import { type Ctx, setup } from "./helpers";

// The purge takes only what has been useless for 30 days. Whoever is signed in stays in; the history stays.
let c: Ctx;
const DAY = 86_400_000;
const at = (days: number) => new Date(Date.now() + days * DAY);
const f = { user: "", org: "" };

beforeAll(async () => {
  c = await setup();
  const { db } = c.services;
  f.user = (await c.services.users.create({ email: "p@purge.test", name: "P" })).id;
  f.org = (await db.organization.create({ data: { slug: "purge", name: "Purge" } })).id;
});
afterAll(async () => {
  await c.app.close();
});
const base = () => ({
  userId: f.user,
  orgId: f.org,
  applicationId: randomUUID(),
  sid: randomUUID(),
  scope: "openid",
  amr: ["pwd"],
  authTime: new Date(),
});

test("sessions: expired or ended more than 30 days ago go; the others stay", async () => {
  const { db, maintenance } = c.services;
  const make = (expiresAt: Date, revokedAt: Date | null = null) =>
    db.session.create({ data: { tokenHash: randomUUID(), userId: f.user, amr: ["pwd"], expiresAt, revokedAt } });
  const old = [await make(at(-31)), await make(at(90), at(-31))];
  const keep = [await make(at(-29)), await make(at(1)), await make(at(1), at(-1))];
  await maintenance.purge();
  const left = (await db.session.findMany({ where: { userId: f.user } })).map((s) => s.id);
  expect(left.sort()).toEqual(keep.map((s) => s.id).sort());
  expect(left).not.toContain(old[0]!.id);
});

test("a sign-in kept alive for months loses its old tokens, not itself", async () => {
  const { db, maintenance } = c.services;
  const family = (o: { revokedAt?: Date; createdAt?: Date; sid?: string }, tokens: Date[]) =>
    db.refreshFamily.create({
      data: {
        ...base(),
        ...o,
        tokens: {
          create: tokens.map((expiresAt) => ({ tokenHash: randomUUID(), expiresAt, usedAt: expiresAt < new Date() ? at(-40) : null })),
        },
      },
      include: { tokens: true },
    });
  const alive = await family({ createdAt: at(-200) }, [at(-100), at(-31), at(-5), at(20)]);
  const dead = await family({ createdAt: at(-200) }, [at(-100), at(-31)]);
  const ended = await family({ createdAt: at(-200), revokedAt: at(-31) }, [at(20)]);
  const justEnded = await family({ revokedAt: at(-1) }, [at(20)]);
  const starting = await family({}, []); // between its creation and its first token
  // no refresh token at all, but the session lives: a logout still has to find the application
  const session = await db.session.create({ data: { tokenHash: randomUUID(), userId: f.user, amr: ["pwd"], expiresAt: at(5) } });
  const quiet = await family({ createdAt: at(-60), sid: session.id }, []);
  await maintenance.purge();
  const left = await db.refreshFamily.findMany({ where: { userId: f.user }, include: { tokens: true } });
  expect(left.map((x) => x.id).sort()).toEqual([alive.id, justEnded.id, starting.id, quiet.id].sort());
  expect(left.find((x) => x.id === alive.id)!.tokens).toHaveLength(2);
  expect([dead.id, ended.id].some((id) => left.some((x) => x.id === id))).toBe(false);
});

test("codes, password links and invitation links go; the invitation and the audit stay", async () => {
  const { db, maintenance } = c.services;
  const code = (codeHash: string, expiresAt: Date) =>
    db.authCode.create({ data: { ...base(), codeHash, redirectUri: "http://x/cb", codeChallenge: "c", expiresAt } });
  await code("old", at(-31));
  await code("new", at(-1));
  for (const d of [-31, -1, 1])
    await db.oneTimeToken.create({ data: { kind: "reset", userId: f.user, tokenHash: randomUUID(), expiresAt: at(d) } });
  const inv = await db.invitation.create({
    data: {
      orgId: f.org,
      email: "i@purge.test",
      expiresAt: at(-31),
      links: { create: [-31, -1].map((d) => ({ tokenHash: randomUUID(), expiresAt: at(d) })) },
    },
  });
  const event = await db.auditEvent.create({ data: { action: "org.create", at: at(-900) } });
  const counts = await maintenance.purge();
  expect(counts).toEqual({
    sessions: 0,
    consoleCodes: 0,
    codes: 1,
    refreshTokens: 0,
    refreshFamilies: 0,
    passwordLinks: 1,
    invitationLinks: 1,
    googleSignIns: 0,
    loginAttempts: 0,
  });
  expect((await db.authCode.findMany()).map((x) => x.codeHash)).toEqual(["new"]);
  expect(await db.oneTimeToken.count()).toBe(2);
  expect(await db.invitationLink.count({ where: { invitationId: inv.id } })).toBe(1);
  expect(await db.invitation.count({ where: { id: inv.id } })).toBe(1);
  expect(await db.auditEvent.count({ where: { id: event.id } })).toBe(1);
});

test("more rows than one batch", async () => {
  const { db, maintenance } = c.services;
  await db.session.createMany({
    data: Array.from({ length: 2500 }, () => ({ tokenHash: randomUUID(), userId: f.user, amr: ["pwd"], expiresAt: at(-60) })),
  });
  expect((await maintenance.purge()).sessions).toBe(2500);
});
