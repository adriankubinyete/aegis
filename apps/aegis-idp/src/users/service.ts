import { randomUUID } from "node:crypto";
import { type Usage, usageWhere } from "../common/attention";
import { conflict, notFound } from "../common/errors";
import { isUniqueViolation } from "../common/guards";
import { cursorOf, type PageQuery, type Sort, sorted, toPage } from "../common/paging";
import type { Db } from "../database";
import type { UsersService } from "./contract";

type Kind = "HUMAN" | "SERVICE";
type Status = "ACTIVE" | "SUSPENDED";

/** PENDING: a person who never chose a password nor came in with Google (ACTIVE leaves them out) */
function statusWhere(status?: Status | "PENDING") {
  const waiting = { AND: [{ kind: "HUMAN" as const }, { password: null, federated: { none: {} } }] };
  if (status === "PENDING") return { status: "ACTIVE" as const, ...waiting };
  if (status === "ACTIVE") return { status, NOT: waiting };
  return status ? { status } : {};
}

export class PrismaUsersService implements UsersService {
  constructor(private db: Db) {}

  async setAvatar(userId: string, img: { type: string; data: Uint8Array<ArrayBuffer> }) {
    const row = { ...img, key: randomUUID() }; // the address of the old picture stops working
    const [, user] = await this.db.$transaction([
      this.db.userAvatar.upsert({ where: { userId }, create: { userId, ...row }, update: row }),
      this.db.user.update({ where: { id: userId }, data: { avatarUpdatedAt: new Date() } }),
    ]);
    return user;
  }
  async removeAvatar(userId: string) {
    const [, user] = await this.db.$transaction([
      this.db.userAvatar.deleteMany({ where: { userId } }),
      this.db.user.update({ where: { id: userId }, data: { avatarUpdatedAt: null } }),
    ]);
    return user;
  }
  rename(userId: string, name: string) {
    return this.db.user.update({ where: { id: userId }, data: { name } });
  }
  avatar(by: { userId: string } | { key: string }) {
    return this.db.userAvatar.findUnique({ where: by, select: { type: true, data: true } });
  }
  async pictureKey(userId: string) {
    return (await this.db.userAvatar.findUnique({ where: { userId }, select: { key: true } }))?.key ?? null;
  }

  async create(input: { email: string; name: string; kind?: Kind }) {
    try {
      return await this.db.user.create({ data: { kind: "HUMAN", ...input } });
    } catch (e) {
      throw isUniqueViolation(e) ? conflict("Email already registered") : e;
    }
  }
  byId(id: string) {
    return this.db.user.findUnique({ where: { id } });
  }
  byEmail(email: string) {
    return this.db.user.findUnique({ where: { email: email.toLowerCase() } });
  }
  async actorsOf(ids: string[]) {
    const rows = await this.db.user.findMany({
      where: { id: { in: [...new Set(ids)] } },
      select: { id: true, email: true, avatarUpdatedAt: true },
    });
    return Object.fromEntries(rows.map((u) => [u.id, { email: u.email, avatarUpdatedAt: u.avatarUpdatedAt }]));
  }
  async markEmailVerified(id: string) {
    await this.db.user.updateMany({ where: { id, emailVerifiedAt: null }, data: { emailVerifiedAt: new Date() } });
  }
  async markSeen(id: string) {
    const now = new Date();
    const old = { OR: [{ lastSeenAt: null }, { lastSeenAt: { lt: new Date(now.getTime() - 3_600_000) } }] };
    await this.db.user.updateMany({ where: { id, ...old }, data: { lastSeenAt: now } });
  }
  async mustGet(id: string) {
    return (
      (await this.byId(id)) ??
      (() => {
        throw notFound("User");
      })()
    );
  }
  /** newest first, keyset paged; `q` searches email and name over every user; `orgId` keeps that org's members */
  async list(
    page: PageQuery & Sort & { orgId?: string; status?: "ACTIVE" | "SUSPENDED" | "PENDING"; kind?: "HUMAN" | "SERVICE"; usage?: Usage },
  ) {
    const where = {
      ...(page.q
        ? {
            OR: [
              { email: { contains: page.q, mode: "insensitive" as const } },
              { name: { contains: page.q, mode: "insensitive" as const } },
            ],
          }
        : {}),
      ...(page.orgId ? { memberships: { some: { orgId: page.orgId } } } : {}),
      ...statusWhere(page.status),
      ...(page.kind ? { kind: page.kind } : {}),
    };
    const usage = page.usage ? usageWhere(page.usage) : {};
    const o = sorted(page, cursorOf(page));
    const [rows, total] = await Promise.all([
      this.db.user.findMany({
        where: { AND: [where, usage, o.after] },
        orderBy: o.orderBy,
        include: { password: { select: { userId: true } }, federated: { select: { id: true } } },
        skip: page.offset,
        take: page.limit + 1,
      }),
      this.db.user.count({ where: { AND: [where, usage] } }),
    ]);
    const p = toPage(rows, page.limit, o.key, total);
    // the orgs each person on this page belongs to (by name), for the list's chips
    const ms = await this.db.orgMember.findMany({
      where: { userId: { in: p.items.map((u) => u.id) } },
      select: { id: true, userId: true, status: true, org: { select: { id: true, name: true, iconUpdatedAt: true } } },
      orderBy: { org: { name: "asc" } },
    });
    const orgsOf = new Map<
      string,
      { id: string; name: string; iconUpdatedAt: Date | null; memberId: string; status: "ACTIVE" | "SUSPENDED" }[]
    >();
    for (const m of ms) orgsOf.set(m.userId, [...(orgsOf.get(m.userId) ?? []), { ...m.org, memberId: m.id, status: m.status }]);
    return {
      ...p,
      items: p.items.map(({ password, federated, ...u }) => ({
        ...u,
        activated: !!password || federated.length > 0 || u.kind === "SERVICE",
        orgs: orgsOf.get(u.id) ?? [],
      })),
    };
  }
  setStatus(id: string, status: Status) {
    return this.db.user.update({ where: { id }, data: { status } });
  }
  async remove(id: string) {
    await this.db.user.delete({ where: { id } });
  }
}
