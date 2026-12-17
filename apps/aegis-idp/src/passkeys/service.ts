import {
  type AuthenticationResponseJSON,
  type AuthenticatorTransport,
  generateAuthenticationOptions,
  generateRegistrationOptions,
  type RegistrationResponseJSON,
  verifyAuthenticationResponse,
  verifyRegistrationResponse,
} from "@simplewebauthn/server";
import { type Cache, cached } from "../common/cache";
import { AppError, conflict, notFound } from "../common/errors";
import { isUniqueViolation } from "../common/guards";
import type { Db } from "../database";
import type { Metrics } from "../observability";
import type { CeremonyBinding, PasskeysService, PasskeyView } from "./contract";

const CHALLENGE_TTL_MS = 5 * 60_000;
type Kind = "register" | "login" | "stepup";
type Bind = CeremonyBinding;
export const passkeyFailed = () => new AppError(400, "passkey_failed", "Passkey verification failed");
export const passkeyView = (p: PasskeyView): PasskeyView => ({
  id: p.id,
  label: p.label,
  deviceType: p.deviceType,
  backedUp: p.backedUp,
  createdAt: p.createdAt,
  lastUsedAt: p.lastUsedAt,
});
const countKey = (userId: string) => `passkeys:count:${userId}`;
const userHandle = (userId: string) => Buffer.from(userId).toString("base64url");

/** WebAuthn ceremonies (SimpleWebAuthn) and the passkey store. Challenges are server-side, single use, 5 min, bound to user + session when there is one. */
export class PrismaPasskeysService implements PasskeysService {
  constructor(
    private db: Db,
    private d: { rpId: string; rpName: string; origins: string[]; metrics: Metrics; cache: Cache; warn?: (msg: string) => void },
  ) {}

  count(userId: string) {
    return cached(this.d.cache, countKey(userId), () => this.db.passkeyCredential.count({ where: { userId } }));
  }
  async list(userId: string) {
    return (await this.db.passkeyCredential.findMany({ where: { userId }, orderBy: { createdAt: "asc" } })).map(passkeyView);
  }
  async rename(userId: string, id: string, label: string) {
    const r = await this.db.passkeyCredential.updateMany({ where: { id, userId }, data: { label } });
    if (!r.count) throw notFound("Passkey");
    return passkeyView((await this.db.passkeyCredential.findUnique({ where: { id } }))!);
  }
  async remove(userId: string, id: string) {
    const r = await this.db.passkeyCredential.deleteMany({ where: { id, userId } });
    if (!r.count) throw notFound("Passkey");
    await this.d.cache.del(countKey(userId));
  }
  async removeAll(userId: string) {
    await this.db.passkeyCredential.deleteMany({ where: { userId } });
    await this.d.cache.del(countKey(userId));
  }

  // ---- registration
  async registrationOptions(user: { id: string; email: string; name: string }, sessionId: string) {
    const existing = await this.db.passkeyCredential.findMany({
      where: { userId: user.id },
      select: { credentialId: true, transports: true },
    });
    const options = await generateRegistrationOptions({
      rpName: this.d.rpName,
      rpID: this.d.rpId,
      userName: user.email,
      userDisplayName: user.name,
      userID: new TextEncoder().encode(user.id),
      attestationType: "none",
      authenticatorSelection: { residentKey: "required", userVerification: "required" },
      excludeCredentials: existing.map((c) => ({ id: c.credentialId, transports: c.transports as AuthenticatorTransport[] })),
    });
    await this.saveChallenge("register", options.challenge, { userId: user.id, sessionId });
    return { ...options }; // plain object for the JSON response schema
  }
  async register(bind: Bind, response: RegistrationResponseJSON, label: string) {
    const fail = () => {
      this.d.metrics.passkeyCeremonies.inc({ ceremony: "register", result: "failure" });
      return passkeyFailed();
    };
    const v = await verifyRegistrationResponse({
      response,
      expectedChallenge: (ch) => this.claim("register", ch, bind),
      expectedOrigin: this.d.origins,
      expectedRPID: this.d.rpId,
      requireUserVerification: true,
    }).catch((e) => {
      this.d.warn?.(`passkey verification failed: ${(e as Error).message}`); // origin/rpID/challenge mismatch: no secrets
      throw fail();
    });
    if (!v.verified) throw fail();
    const { credential, credentialDeviceType, credentialBackedUp } = v.registrationInfo;
    try {
      const p = await this.db.passkeyCredential.create({
        data: {
          userId: bind.userId,
          credentialId: credential.id,
          publicKey: Buffer.from(credential.publicKey),
          counter: BigInt(credential.counter),
          transports: response.response.transports ?? [],
          deviceType: credentialDeviceType,
          backedUp: credentialBackedUp,
          label,
        },
      });
      this.d.metrics.passkeyCeremonies.inc({ ceremony: "register", result: "success" });
      await this.d.cache.del(countKey(bind.userId));
      return passkeyView(p);
    } catch (e) {
      if (isUniqueViolation(e)) throw conflict("This passkey is already registered");
      throw e;
    }
  }

  // ---- authentication: discoverable login (no user yet) or step-up (bound to the session's user)
  async authenticationOptions(kind: "login" | "stepup", bind?: Bind) {
    const allow = bind
      ? await this.db.passkeyCredential.findMany({ where: { userId: bind.userId }, select: { credentialId: true, transports: true } })
      : [];
    const options = await generateAuthenticationOptions({
      rpID: this.d.rpId,
      userVerification: "required",
      ...(bind
        ? { allowCredentials: allow.map((c) => ({ id: c.credentialId, transports: c.transports as AuthenticatorTransport[] })) }
        : {}),
    });
    await this.saveChallenge(kind, options.challenge, bind);
    return { ...options };
  }
  /** Returns the authenticated user id, or throws passkey_failed. */
  async authenticate(kind: "login" | "stepup", response: AuthenticationResponseJSON, bind?: Bind) {
    const fail = () => {
      this.d.metrics.passkeyCeremonies.inc({ ceremony: kind, result: "failure" });
      return passkeyFailed();
    };
    const cred = await this.db.passkeyCredential.findUnique({ where: { credentialId: response.id } });
    if (!cred || (bind && cred.userId !== bind.userId)) throw fail();
    // discoverable login trusts the credential's owner only if the authenticator returns the same user handle we registered
    if (kind === "login" && response.response.userHandle !== userHandle(cred.userId)) throw fail();
    const v = await verifyAuthenticationResponse({
      response,
      expectedChallenge: (ch) => this.claim(kind, ch, bind),
      expectedOrigin: this.d.origins,
      expectedRPID: this.d.rpId,
      requireUserVerification: true,
      credential: {
        id: cred.credentialId,
        publicKey: new Uint8Array(cred.publicKey),
        counter: Number(cred.counter),
        transports: cred.transports as AuthenticatorTransport[],
      },
    }).catch((e) => {
      this.d.warn?.(`passkey verification failed: ${(e as Error).message}`); // origin/rpID/challenge mismatch: no secrets
      throw fail();
    });
    if (!v.verified) throw fail();
    await this.db.passkeyCredential.update({
      where: { id: cred.id },
      data: { counter: BigInt(v.authenticationInfo.newCounter), lastUsedAt: new Date() },
    });
    this.d.metrics.passkeyCeremonies.inc({ ceremony: kind, result: "success" });
    return cred.userId;
  }

  // ---- challenges
  private async saveChallenge(kind: Kind, challenge: string, bind?: Bind) {
    const now = new Date();
    // ponytail: opportunistic purge on every new challenge; move to the planned maintenance job if this table gets hot
    await this.db.webauthnChallenge.deleteMany({ where: { expiresAt: { lt: now } } });
    await this.db.webauthnChallenge.create({
      data: { kind, challenge, userId: bind?.userId, sessionId: bind?.sessionId, expiresAt: new Date(now.getTime() + CHALLENGE_TTL_MS) },
    });
  }
  /** Atomic single use: only one verification can flip usedAt. */
  private async claim(kind: Kind, challenge: string, bind?: Bind) {
    const now = new Date();
    const r = await this.db.webauthnChallenge.updateMany({
      where: { challenge, kind, usedAt: null, expiresAt: { gt: now }, userId: bind?.userId ?? null, sessionId: bind?.sessionId ?? null },
      data: { usedAt: now },
    });
    return r.count === 1;
  }
}
