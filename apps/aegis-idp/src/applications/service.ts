import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { closeEveryone } from "../common/app-access";
import { type Cache, cached } from "../common/cache";
import { conflict, notFound } from "../common/errors";
import { isUniqueViolation } from "../common/guards";
import { checkImage, appIconUrl as iconUrl } from "../common/images";
import { cursorOf, type PageQuery, type Sort, sorted, toPage } from "../common/paging";
import type { Application, Db } from "../database";
import type { ApplicationChanges, ApplicationsService, NewApplication } from "./contract";

const sha = (s: string) => createHash("sha256").update(s).digest("hex");
/** "aegis_cs_" and 4 of the 43 random characters: enough to tell two secrets apart, far too few to guess one */
const hint = (secret: string) => secret.slice(0, 13);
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
    // the slug starts every permission key, and "aegis:..." are the permissions of Aegis itself
    if (i.slug === "aegis") throw conflict("This slug is reserved");
    const clientSecret = i.confidential ? `aegis_cs_${randomBytes(32).toString("base64url")}` : null;
    try {
      const app = await this.db.application.create({
        data: {
          slug: i.slug,
          name: i.name,
          kind: i.kind,
          redirectUris: i.redirectUris,
          postLogoutRedirectUris: i.postLogoutRedirectUris,
          requireMfa: i.requireMfa,
          clientId: `app_${randomBytes(12).toString("hex")}`,
          clientSecretHash: clientSecret && sha(clientSecret),
          clientSecretHint: clientSecret && hint(clientSecret),
        },
      });
      return { app, clientSecret };
    } catch (e) {
      throw isUniqueViolation(e) ? conflict("Application slug already exists") : e;
    }
  }
  async setStatus(id: string, status: "ACTIVE" | "SUSPENDED") {
    await this.mustGet(id);
    const updated = await this.db.application.update({ where: { id }, data: { status } });
    await this.forget(updated); // /authorize and /token read the cached row: they must see it at once
    return updated;
  }
  /** Deletes the app and takes it from every org that had it (their access, roles and groups go with the link). */
  async remove(id: string) {
    const app = await this.mustGet(id);
    const [{ count: orgs }] = await this.db.$transaction([
      this.db.orgApplication.deleteMany({ where: { applicationId: id } }),
      this.db.application.delete({ where: { id } }),
    ]);
    await this.forget(app);
    return { ...app, orgs };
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
    if (data.provisioning && app.clientSecretHash === null)
      throw conflict("Only an application with a client secret can manage organizations");
    const updated = await this.db.$transaction(async (tx) => {
      const row = await tx.application.update({ where: { id: app.id }, data }); // locks the row: see setEveryone
      if (data.kind === "CONTROLLED") await closeEveryone(tx, app.id);
      return row;
    });
    await this.forget(updated);
    return updated;
  }
  async rotateSecret(id: string) {
    const app = await this.mustGet(id);
    if (app.clientSecretHash === null) throw conflict("Public clients have no secret");
    const clientSecret = `aegis_cs_${randomBytes(32).toString("base64url")}`;
    const updated = await this.db.application.update({
      where: { id },
      data: { clientSecretHash: sha(clientSecret), clientSecretHint: hint(clientSecret) },
    });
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
