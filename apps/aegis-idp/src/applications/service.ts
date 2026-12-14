import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { conflict, notFound } from "../common/errors";
import { isUniqueViolation } from "../common/guards";
import type { Db } from "../database";

const sha = (s: string) => createHash("sha256").update(s).digest("hex");
type AppRow = NonNullable<Awaited<ReturnType<ApplicationsService["getById"]>>>;
export const toDto = ({ clientSecretHash, ...a }: AppRow) => ({ ...a, confidential: clientSecretHash !== null });

export class ApplicationsService {
  constructor(private db: Db) {}

  async create(i: {
    slug: string;
    name: string;
    confidential: boolean;
    redirectUris: string[];
    postLogoutRedirectUris: string[];
    requireMfa: boolean;
  }) {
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
    return this.db.application.findUnique({ where: { id } });
  }
  async mustGet(id: string) {
    return (
      (await this.getById(id)) ??
      (() => {
        throw notFound("Application");
      })()
    );
  }
  getByClientId(clientId: string) {
    return this.db.application.findUnique({ where: { clientId } });
  }
  list() {
    return this.db.application.findMany({ orderBy: { slug: "asc" } });
  }
  async update(id: string, data: { name?: string; redirectUris?: string[]; postLogoutRedirectUris?: string[] }) {
    await this.mustGet(id);
    return this.db.application.update({ where: { id }, data });
  }
  async rotateSecret(id: string) {
    const app = await this.mustGet(id);
    if (app.clientSecretHash === null) throw conflict("Public clients have no secret");
    const clientSecret = `aegis_cs_${randomBytes(32).toString("base64url")}`;
    return { app: await this.db.application.update({ where: { id }, data: { clientSecretHash: sha(clientSecret) } }), clientSecret };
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
