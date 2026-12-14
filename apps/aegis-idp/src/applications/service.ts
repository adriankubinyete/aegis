import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { type Cache, cached } from "../common/cache";
import { conflict, notFound } from "../common/errors";
import { isUniqueViolation } from "../common/guards";
import type { Application, Db } from "../database";
import type { ApplicationChanges, ApplicationsService, NewApplication } from "./contract";

const sha = (s: string) => createHash("sha256").update(s).digest("hex");
export const toDto = ({ clientSecretHash, ...a }: Application) => ({ ...a, confidential: clientSecretHash !== null });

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
  list() {
    return this.db.application.findMany({ orderBy: { slug: "asc" } });
  }
  async update(id: string, data: ApplicationChanges) {
    const updated = await this.db.application.update({ where: { id: (await this.mustGet(id)).id }, data });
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
  /** constant-time compare of the secret hash */
  checkSecret(app: { clientSecretHash: string | null }, presented: string | undefined): boolean {
    if (app.clientSecretHash === null) return true; // public client: PKCE is the proof
    if (!presented) return false;
    const a = Buffer.from(sha(presented)),
      b = Buffer.from(app.clientSecretHash);
    return a.length === b.length && timingSafeEqual(a, b);
  }
}
