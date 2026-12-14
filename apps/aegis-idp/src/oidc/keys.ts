import { calculateJwkThumbprint, exportJWK, generateKeyPair, importJWK, type JWK } from "jose";
import { isUniqueViolation } from "../common/guards";
import type { Db } from "../database";

const b64 = (b: ArrayBuffer | Uint8Array) => Buffer.from(b instanceof Uint8Array ? b : new Uint8Array(b)).toString("base64");

/** Signing keys in DB. Private JWK is AES-GCM encrypted with an env KEK. RS256 (the OIDC-mandatory alg). */
export class KeyStore {
  private kek: Promise<CryptoKey>;
  private cache: { at: number; kid: string; key: CryptoKey } | null = null;
  constructor(
    private db: Db,
    kekB64: string,
    /** seconds a token signed by a retired key can still be alive */ private retireGrace: number,
  ) {
    this.kek = crypto.subtle.importKey("raw", Buffer.from(kekB64, "base64"), "AES-GCM", false, ["encrypt", "decrypt"]);
  }

  private async seal(jwk: JWK) {
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const ct = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, await this.kek, new TextEncoder().encode(JSON.stringify(jwk)));
    return `${b64(iv)}.${b64(ct)}`;
  }
  private async unseal(s: string): Promise<JWK> {
    const [iv, ct] = s.split(".").map((p) => Buffer.from(p, "base64"));
    return JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({ name: "AES-GCM", iv }, await this.kek, ct!)));
  }

  private async generate() {
    const { publicKey, privateKey } = await generateKeyPair("RS256", { extractable: true, modulusLength: 2048 });
    const pub = await exportJWK(publicKey);
    const kid = await calculateJwkThumbprint(pub);
    return { kid, publicJwk: { ...pub, kid, alg: "RS256", use: "sig" }, privateJwkEnc: await this.seal(await exportJWK(privateKey)) };
  }

  hasActive = async () => !!(await this.db.signingKey.findFirst({ where: { retiredAt: null } }));

  /** Creates the first key if none exists (idempotent; the partial unique index makes concurrent boots safe). */
  async ensureActive() {
    if (await this.hasActive()) return;
    try {
      await this.db.signingKey.create({ data: await this.generate() });
    } catch (e) {
      if (!isUniqueViolation(e)) throw e;
    }
  }

  /** Retires the active key (kept in JWKS until its tokens expire) and activates a fresh one. */
  async rotate() {
    const fresh = await this.generate();
    const now = new Date();
    await this.db.$transaction([
      this.db.signingKey.updateMany({
        where: { retiredAt: null },
        data: { retiredAt: now, notAfter: new Date(now.getTime() + this.retireGrace * 1000) },
      }),
      this.db.signingKey.create({ data: fresh }),
    ]);
    this.cache = null;
    return fresh.kid;
  }

  async signer() {
    if (this.cache && Date.now() - this.cache.at < 30_000) return this.cache;
    const row = await this.db.signingKey.findFirst({ where: { retiredAt: null } });
    if (!row) throw new Error("no active signing key");
    this.cache = { at: Date.now(), kid: row.kid, key: (await importJWK(await this.unseal(row.privateJwkEnc), "RS256")) as CryptoKey };
    return this.cache;
  }

  /** Active key + retired keys still within their grace window. */
  async jwks() {
    const rows = await this.db.signingKey.findMany({
      where: { OR: [{ retiredAt: null }, { notAfter: { gt: new Date() } }] },
      orderBy: { createdAt: "desc" },
    });
    return { keys: rows.map((r) => r.publicJwk as JWK) };
  }
}
