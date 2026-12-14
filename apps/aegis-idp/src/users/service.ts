import { conflict, notFound } from "../common/errors";
import { isUniqueViolation } from "../common/guards";
import type { Db } from "../database";
import type { UsersService } from "./contract";

type Kind = "HUMAN" | "SERVICE";
type Status = "ACTIVE" | "SUSPENDED";

export class PrismaUsersService implements UsersService {
  constructor(private db: Db) {}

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
  async emailsOf(ids: string[]) {
    const rows = await this.db.user.findMany({ where: { id: { in: [...new Set(ids)] } }, select: { id: true, email: true } });
    return Object.fromEntries(rows.map((u) => [u.id, u.email]));
  }
  async mustGet(id: string) {
    return (
      (await this.byId(id)) ??
      (() => {
        throw notFound("User");
      })()
    );
  }
  list(limit: number) {
    return this.db.user.findMany({ take: limit, orderBy: { createdAt: "desc" } });
  }
  setStatus(id: string, status: Status) {
    return this.db.user.update({ where: { id }, data: { status } });
  }
}
