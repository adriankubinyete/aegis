import { PrismaPg } from "@prisma/adapter-pg";
import { Pool } from "pg";
import { PrismaClient } from "./generated/client";

export type { Prisma } from "./generated/client";
export * from "./generated/enums";

export type DbHooks = { onQuery?: (model: string, op: string, seconds: number) => void };

export function createDb(url: string, hooks: DbHooks = {}) {
  const pool = new Pool({ connectionString: url });
  const base = new PrismaClient({ adapter: new PrismaPg(pool) });
  const db = base.$extends({
    query: {
      async $allOperations({ model, operation, args, query }) {
        const t = performance.now();
        try {
          return await query(args);
        } finally {
          hooks.onQuery?.(model ?? "raw", operation, (performance.now() - t) / 1000);
        }
      },
    },
  });
  return {
    db,
    pool,
    close: async () => {
      await base.$disconnect();
      await pool.end();
    },
  };
}
export type Db = ReturnType<typeof createDb>["db"];

/** Row types used in module contracts (plain data, no Prisma client behaviour). */
export type {
  Application,
  AuditEvent,
  Invitation,
  Organization,
  OrgMember,
  Permission,
  Role,
  RolePermission,
  TotpCredential,
  User,
} from "./generated/client";
