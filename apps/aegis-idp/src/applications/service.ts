import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { type Cache, cached } from "../common/cache";
import { conflict, notFound } from "../common/errors";
import { isUniqueViolation } from "../common/guards";
import { checkImage, appIconUrl as iconUrl } from "../common/images";
import { cursorOf, type PageQuery, type Sort, sorted, toPage } from "../common/paging";
import type { Application, Db } from "../database";
import type { ApplicationChanges, ApplicationsService, NewApplication } from "./contract";

const sha = (s: string) => createHash("sha256").update(s).digest("hex");
export const toDto = ({ clientSecretHash, iconUpdatedAt, ...a }: Application) => ({
  ...a,
  confidential: clientSecretHash !== null,
  iconUrl: iconUrl({ clientId: a.clientId, iconUpdatedAt }),
});

export class PrismaApplicationsService implements ApplicationsService {
  constructor(
    private db: Db,
    private cache: Cache,
  ) {}
  /** both lookups of one app: called after every write */
  private forget = (a: Application) => this.cache.del(`apps:id:${a.id}`, `apps:client:${a.clientId}`);

  async create(i: NewApplication) {
    const clientSecret = i.confidential ? `aegis_cs_${randomBytes(32).toString("base64url")}` : null;
    try {
      const app = await this.db.application.create({
        data: {
          slug: i.slug,
          name: i.name,
          redirectUris: i.redirectUris,
          postLogoutRedirectUris: i.postLogoutRedirectUris,
          requireMfa: i.requireMfa,
          clientId: `app_${randomBytes(12).toString("hex")}`,
          clientSecretHash: clientSecret && sha(clientSecret),
        },
      });
      return { app, clientSecret };
    } catch (e) {
      throw isUniqueViolation(e) ? conflict("Application slug already exists") : e;
    }
  }
  async setStatus(id: string, status: "ACTIVE" | "SUSPENDED") {
    const app = await this.mustGet(id);
    if (app.system) throw conflict("The system app cannot be suspended");
    const updated = await this.db.application.update({ where: { id }, data: { status } });
    await this.forget(updated); // /authorize and /token read the cached row: they must see it at once
    return updated;
  }
  async remove(id: string) {
    const app = await this.mustGet(id);
    if (app.system) throw conflict("The system app cannot be deleted");
    const orgs = await this.db.orgApplication.findMany({ where: { applicationId: id }, include: { org: { select: { slug: true } } } });
    if (orgs.length)
      throw conflict(`Organizations still use this app: ${orgs.map((o) => o.org.slug).join(", ")}. Remove their access first.`);
    await this.db.application.delete({ where: { id } });
    await this.forget(app);
    return app;
  }
  async ensureSystem(i: { slug: string; name: string }) {
    const found = await this.db.application.findUnique({ where: { slug: i.slug } });
    if (found?.system) return found;
    const app = found
      ? await this.db.application.update({ where: { id: found.id }, data: { system: true } })
      : await this.db.application.create({
          data: { ...i, system: true, clientId: `app_${randomBytes(12).toString("hex")}`, redirectUris: [], postLogoutRedirectUris: [] },
        });
    await this.forget(app);
    return app;
  }
  getById(id: string) {
    return cached(this.cache, `apps:id:${id}`, () => this.db.application.findUnique({ where: { id } }));
  }
  async mustGet(id: string) {
    return (
      (await this.getById(id)) ??
      (() => {
        throw notFound("Application");
      })()
    );
  }
  /** every /authorize, /token and refresh. The row holds clientSecretHash: rotateSecret must forget it. */
  getByClientId(clientId: string) {
    return cached(this.cache, `apps:client:${clientId}`, () => this.db.application.findUnique({ where: { clientId } }));
  }
  /** every app, or only those entitled to `orgId` (the console scoped to one org) */
  async list(page: PageQuery & Sort & { orgId?: string; status?: "ACTIVE" | "SUSPENDED" }) {
    const where = {
      ...(page.orgId ? { orgs: { some: { orgId: page.orgId } } } : {}),
      ...(page.q
        ? {
            OR: [
              { slug: { contains: page.q, mode: "insensitive" as const } },
              { name: { contains: page.q, mode: "insensitive" as const } },
              { clientId: { contains: page.q, mode: "insensitive" as const } },
            ],
          }
        : {}),
      ...(page.status ? { status: page.status } : {}),
    };
    const o = sorted(page, cursorOf(page));
    const [rows, total] = await Promise.all([
      this.db.application.findMany({ where: { AND: [where, o.after] }, orderBy: o.orderBy, skip: page.offset, take: page.limit + 1 }),
      this.db.application.count({ where }),
    ]);
    return toPage(rows, page.limit, o.key, total);
  }

  async update(id: string, data: ApplicationChanges) {
    const app = await this.mustGet(id);
    if (data.provisioning && (app.system || app.clientSecretHash === null))
      throw conflict("Only an application with a client secret can manage organizations");
    const updated = await this.db.application.update({ where: { id: app.id }, data });
    await this.forget(updated);
    return updated;
  }
  async rotateSecret(id: string) {
    const app = await this.mustGet(id);
    if (app.clientSecretHash === null) throw conflict("Public clients have no secret");
    const clientSecret = `aegis_cs_${randomBytes(32).toString("base64url")}`;
    const updated = await this.db.application.update({ where: { id }, data: { clientSecretHash: sha(clientSecret) } });
    await this.forget(updated);
    return { app: updated, clientSecret };
  }
  async setIcon(id: string, data: Buffer) {
    const { type, data: bytes } = checkImage(data);
    const applicationId = (await this.mustGet(id)).id;
    const [, updated] = await this.db.$transaction([
      this.db.appIcon.upsert({ where: { applicationId }, create: { applicationId, type, data: bytes }, update: { type, data: bytes } }),
      this.db.application.update({ where: { id: applicationId }, data: { iconUpdatedAt: new Date() } }),
    ]);
    await this.forget(updated);
    return updated;
  }
  async ensureIcon(id: string, data: Buffer) {
    if ((await this.mustGet(id)).iconUpdatedAt) return;
    await this.setIcon(id, data);
  }
  async removeIcon(id: string) {
    const applicationId = (await this.mustGet(id)).id;
    const [, updated] = await this.db.$transaction([
      this.db.appIcon.deleteMany({ where: { applicationId } }),
      this.db.application.update({ where: { id: applicationId }, data: { iconUpdatedAt: null } }),
    ]);
    await this.forget(updated);
    return updated;
  }
  /** not cached: the HTTP response is (a new icon is a new URL) */
  async iconByClientId(clientId: string) {
    return this.db.appIcon.findFirst({ where: { application: { clientId } }, select: { type: true, data: true } });
  }
  /** constant-time compare of the secret hash */
  checkSecret(app: { clientSecretHash: string | null }, presented: string | undefined): boolean {
    if (app.clientSecretHash === null) return true; // public client: PKCE is the proof
    if (!presented) return false;
    const a = Buffer.from(sha(presented)),
      b = Buffer.from(app.clientSecretHash);
    return a.length === b.length && timingSafeEqual(a, b);
  }
}
