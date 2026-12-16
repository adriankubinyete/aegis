import { createHash, randomBytes } from "node:crypto";
import type { Db } from "../database";
import type { Metrics } from "../observability";
import type { FederationService, Finished, GoogleClient, GoogleProfile, Refusal } from "./contract";

const sha = (s: string) => createHash("sha256").update(s).digest("hex");
const random = () => randomBytes(32).toString("base64url");
const TTL = 10 * 60 * 1000;
const PROVIDER = "google";
type SignIn =
  { kind: "login"; userId: string; linked: boolean } | { kind: "confirm"; userId: string } | { kind: "refused"; reason: Refusal };

export class PrismaFederationService implements FederationService {
  constructor(
    private db: Db,
    private d: { google: GoogleClient | null; metrics: Metrics; warn: (msg: string, err: unknown) => void },
  ) {}
  get enabled() {
    return this.d.google !== null;
  }

  async start(i: { returnTo: string; linkUserId?: string }) {
    const [state, nonce, verifier] = [random(), random(), random()];
    const expiresAt = new Date(Date.now() + TTL);
    const purpose = i.linkUserId ? "link" : "login";
    await this.db.federationFlow.create({
      data: { stateHash: sha(state), nonce, verifier, purpose, returnTo: i.returnTo, linkUserId: i.linkUserId, expiresAt },
    });
    const challenge = createHash("sha256").update(verifier).digest("base64url");
    return { url: this.d.google!.authorizeUrl({ state, nonce, challenge }), state, expiresAt };
  }

  /** One use: the second of two equal answers finds nothing. */
  private async take(state: string | undefined, purposes: string[]) {
    if (!state) return null;
    const stateHash = sha(state);
    const won = await this.db.federationFlow.updateMany({
      where: { stateHash, purpose: { in: purposes }, usedAt: null, expiresAt: { gt: new Date() } },
      data: { usedAt: new Date() },
    });
    return won.count === 1 ? this.db.federationFlow.findUnique({ where: { stateHash } }) : null;
  }

  async finish(i: { state?: string; cookie?: string; code?: string; error?: string; sessionUserId: string | null }): Promise<Finished> {
    // the cookie ties the answer to the browser that asked: nobody can sign a victim in to an account that is not theirs
    const flow = this.enabled && i.state && i.state === i.cookie ? await this.take(i.state, ["login", "link"]) : null;
    if (!flow) return { kind: "refused", reason: "failed", purpose: "login", returnTo: "/" };
    const { returnTo } = flow;
    const purpose = flow.purpose as "login" | "link";
    const count = (result: string) => purpose === "login" && this.d.metrics.logins.inc({ method: "google", result });
    const refuse = (reason: Refusal): Finished => {
      count(reason);
      return { kind: "refused", reason, purpose, returnTo };
    };
    if (!i.code) return refuse(i.error === "access_denied" ? "canceled" : "failed");
    const who = await this.d.google!.exchange({ code: i.code, verifier: flow.verifier, nonce: flow.nonce }).catch((e) => {
      this.d.warn("google sign-in failed", e);
      return null;
    });
    if (!who) return refuse("failed");
    if (purpose === "link") {
      if (!flow.linkUserId || flow.linkUserId !== i.sessionUserId) return refuse("failed");
      return (await this.link(flow.linkUserId, who)) ? { kind: "linked", userId: flow.linkUserId, returnTo } : refuse("taken");
    }
    const r = await this.signIn(who);
    if (r.kind === "refused") return refuse(r.reason);
    if (r.kind === "confirm") return { kind: "confirm", returnTo, ...(await this.wait(r.userId, who, returnTo)) };
    count("success");
    return { ...r, returnTo };
  }
  /** Keeps Google's answer until the person types the password. */
  private async wait(userId: string, who: GoogleProfile, returnTo: string) {
    const state = random();
    const expiresAt = new Date(Date.now() + TTL);
    await this.db.federationFlow.create({
      data: { stateHash: sha(state), nonce: "", verifier: "", purpose: "confirm", returnTo, linkUserId: userId, ...who, expiresAt },
    });
    return { state, expiresAt };
  }

  private async signIn(who: GoogleProfile): Promise<SignIn> {
    const known = await this.db.federatedIdentity.findUnique({
      where: { provider_subject: { provider: PROVIDER, subject: who.subject } },
      include: { user: true },
    });
    if (known)
      return known.user.status === "ACTIVE"
        ? { kind: "login", userId: known.userId, linked: false }
        : { kind: "refused", reason: "unknown" };
    const user = await this.db.user.findUnique({
      where: { email: who.email },
      include: { password: { select: { userId: true } }, federated: { where: { provider: PROVIDER } } },
    });
    if (user?.kind !== "HUMAN" || user.status !== "ACTIVE") return { kind: "refused", reason: "unknown" };
    // the address changed hands: another Google account had it when this one was connected
    if (user.federated.length) return { kind: "refused", reason: "taken" };
    // An equal address is not enough. Whoever was handed an activation link could have set the password of an address
    // that is not theirs, and wait for its owner to arrive with Google: both sides must have proved the address.
    const proved = who.authoritative && (user.emailVerifiedAt !== null || !user.password);
    if (proved && (await this.link(user.id, who, user.emailVerifiedAt === null))) return { kind: "login", userId: user.id, linked: true };
    return user.password || proved ? { kind: "confirm", userId: user.id } : { kind: "refused", reason: "unknown" };
  }

  /** false: this Google account, or this person, is already connected to another. `unclaimed`: only while nobody set a password. */
  private link(userId: string, who: GoogleProfile, unclaimed = false): Promise<boolean> {
    return this.db.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT 1 FROM "User" WHERE "id" = ${userId}::uuid FOR UPDATE`; // the same lock as using a password link
      const user = await tx.user.findUniqueOrThrow({ where: { id: userId }, include: { password: { select: { userId: true } } } });
      if (unclaimed && user.password) return false;
      const { count } = await tx.federatedIdentity.createMany({
        data: [{ userId, provider: PROVIDER, subject: who.subject, email: who.email }],
        skipDuplicates: true,
      });
      if (!count) return false;
      const now = new Date();
      // activated with Google: the activation link someone may still hold must not set a password on it
      if (!user.password)
        await tx.oneTimeToken.updateMany({ where: { userId, kind: { in: ["activate", "reset"] }, usedAt: null }, data: { usedAt: now } });
      if (who.authoritative && who.email === user.email && !user.emailVerifiedAt)
        await tx.user.update({ where: { id: userId }, data: { emailVerifiedAt: now } });
      return true;
    });
  }

  async pending(cookie: string | undefined) {
    if (!cookie) return null;
    const f = await this.db.federationFlow.findUnique({ where: { stateHash: sha(cookie) } });
    if (f?.purpose !== "confirm" || f.usedAt || f.expiresAt <= new Date()) return null;
    return { userId: f.linkUserId!, email: f.email! };
  }
  async confirm(cookie: string | undefined, userId: string) {
    if ((await this.pending(cookie))?.userId !== userId) return false;
    const f = await this.take(cookie, ["confirm"]);
    return !!f && this.link(userId, { subject: f.subject!, email: f.email!, authoritative: f.authoritative });
  }

  of(userId: string) {
    return this.db.federatedIdentity.findUnique({
      where: { userId_provider: { userId, provider: PROVIDER } },
      select: { email: true, createdAt: true },
    });
  }
  async unlink(userId: string) {
    return (await this.db.federatedIdentity.deleteMany({ where: { userId, provider: PROVIDER } })).count > 0;
  }
}
