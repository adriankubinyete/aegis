// Spike 3: SimpleWebAuthn options generation (no browser, no authenticator).
// Run: bun run spikes/03-webauthn-options.ts
import { generateAuthenticationOptions, generateRegistrationOptions } from "@simplewebauthn/server";

const reg = await generateRegistrationOptions({
  rpName: "Aegis",
  rpID: "localhost",
  userName: "owner@falevox.com.br",
  userID: new TextEncoder().encode("user-1"),
  attestationType: "none",
  authenticatorSelection: { residentKey: "required", userVerification: "required" },
});
const auth = await generateAuthenticationOptions({ rpID: "localhost", userVerification: "required" });
console.log({
  rp: reg.rp,
  residentKey: reg.authenticatorSelection?.residentKey,
  uv: reg.authenticatorSelection?.userVerification,
  algs: reg.pubKeyCredParams.map((p) => p.alg),
  challengeBytes: Buffer.from(reg.challenge, "base64url").length,
  authUv: auth.userVerification,
  authAllowCredentials: auth.allowCredentials ?? "none (discoverable)",
});
if (reg.rp.name !== "Aegis" || reg.authenticatorSelection?.userVerification !== "required" || auth.userVerification !== "required")
  process.exit(1);
