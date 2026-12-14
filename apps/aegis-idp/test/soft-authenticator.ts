import {
  createHash,
  createPrivateKey,
  createPublicKey,
  generateKeyPairSync,
  type KeyObject,
  randomBytes,
  sign,
  type webcrypto,
} from "node:crypto";
import { isoCBOR } from "@simplewebauthn/server/helpers";

/** Software WebAuthn authenticator (ES256, "none" attestation, UP+UV) for tests and the e2e example.
 *  It is not a real browser or authenticator: it proves the server side of the ceremonies only. */
export class SoftAuthenticator {
  private key: { privateKey: KeyObject; publicKey: KeyObject };
  readonly credId: Buffer<ArrayBuffer>;
  counter = 0;
  userHandle?: string;
  constructor(
    readonly origin: string,
    readonly rpId: string,
    saved?: Saved,
  ) {
    if (saved) {
      const privateKey = createPrivateKey({ key: saved.key, format: "jwk" });
      this.key = { privateKey, publicKey: createPublicKey(privateKey) };
      this.credId = Buffer.from(Buffer.from(saved.credId, "base64url"));
      this.counter = saved.counter;
      this.userHandle = saved.userHandle;
    } else {
      this.key = generateKeyPairSync("ec", { namedCurve: "P-256" });
      this.credId = randomBytes(16);
    }
  }
  get id() {
    return this.credId.toString("base64url");
  }
  /** Persist between runs (the e2e example); it holds a private key, keep it out of git. */
  save(): Saved & { origin: string; rpId: string } {
    return {
      origin: this.origin,
      rpId: this.rpId,
      key: this.key.privateKey.export({ format: "jwk" }),
      credId: this.id,
      counter: this.counter,
      userHandle: this.userHandle,
    };
  }
  static load(s: ReturnType<SoftAuthenticator["save"]>) {
    return new SoftAuthenticator(s.origin, s.rpId, s);
  }

  private authData(attested: boolean) {
    const counter = Buffer.alloc(4);
    counter.writeUInt32BE(this.counter);
    const parts = [sha(this.rpId), Buffer.from([0x01 | 0x04 | (attested ? 0x40 : 0)]), counter]; // UP | UV | AT
    if (attested) {
      const jwk = this.key.publicKey.export({ format: "jwk" });
      const cose = new Map<number, number | Uint8Array>([
        [1, 2],
        [3, -7],
        [-1, 1],
        [-2, Buffer.from(jwk.x!, "base64url")],
        [-3, Buffer.from(jwk.y!, "base64url")],
      ]);
      const len = Buffer.alloc(2);
      len.writeUInt16BE(this.credId.length);
      parts.push(Buffer.alloc(16), len, this.credId, Buffer.from(isoCBOR.encode(cose as never)));
    }
    return Buffer.concat(parts);
  }

  /** navigator.credentials.create() -> RegistrationResponseJSON */
  create(options: { challenge: string; user: { id: string } }, o: { origin?: string } = {}) {
    this.userHandle = options.user.id;
    const clientDataJSON = Buffer.from(
      JSON.stringify({ type: "webauthn.create", challenge: options.challenge, origin: o.origin ?? this.origin }),
    );
    const attestationObject = isoCBOR.encode(
      new Map<string, unknown>([
        ["fmt", "none"],
        ["attStmt", new Map()],
        ["authData", this.authData(true)],
      ]) as never,
    );
    return {
      id: this.id,
      rawId: this.id,
      type: "public-key",
      clientExtensionResults: {},
      response: { clientDataJSON: b64u(clientDataJSON), attestationObject: b64u(attestationObject), transports: ["internal"] },
    };
  }

  /** navigator.credentials.get() -> AuthenticationResponseJSON (signature is DER, as WebAuthn uses for ES256) */
  get(options: { challenge: string }, o: { origin?: string } = {}) {
    this.counter++;
    const clientDataJSON = Buffer.from(
      JSON.stringify({ type: "webauthn.get", challenge: options.challenge, origin: o.origin ?? this.origin }),
    );
    const authenticatorData = this.authData(false);
    const signature = sign("sha256", Buffer.concat([authenticatorData, sha(clientDataJSON)]), this.key.privateKey);
    return {
      id: this.id,
      rawId: this.id,
      type: "public-key",
      clientExtensionResults: {},
      response: {
        clientDataJSON: b64u(clientDataJSON),
        authenticatorData: b64u(authenticatorData),
        signature: b64u(signature),
        userHandle: this.userHandle,
      },
    };
  }
}
type Saved = { key: webcrypto.JsonWebKey; credId: string; counter: number; userHandle?: string };
const sha = (b: Uint8Array | string) => createHash("sha256").update(b).digest();
const b64u = (b: Uint8Array) => Buffer.from(b).toString("base64url");
