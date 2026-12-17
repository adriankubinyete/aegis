/**
 * Authentication levels, lowest to highest. `acr` in tokens, `acr_values` from RPs, and every
 * "is this session strong enough?" check derive from the session's `amr` through this file.
 *   password: one factor: the password, or Google
 *   mfa:      password + a code-based second factor (TOTP now; email/SMS codes later), or a recovery code
 *   phr:      passkey (phishing-resistant)
 */
export type Level = "password" | "mfa" | "phr";
export const ACR: Record<Level, string> = {
  password: "urn:aegis:acr:password",
  mfa: "urn:aegis:acr:mfa",
  phr: "urn:aegis:acr:phr",
};
/** `amr` values each method adds to a session (RFC 8176; `rec` = recovery code, ours). */
export const AMR = { password: ["pwd"], otp: ["otp"], passkey: ["hwk", "user"], recovery: ["rec"], google: ["fed"] } as const;

const RANK: Record<Level, number> = { password: 0, mfa: 1, phr: 2 };
export const levelOf = (amr: readonly string[]): Level =>
  amr.includes("hwk") ? "phr" : amr.includes("otp") || amr.includes("rec") ? "mfa" : "password";
export const atLeast = (amr: readonly string[], l: Level) => RANK[levelOf(amr)] >= RANK[l];
export const maxLevel = (a: Level, b: Level): Level => (RANK[a] >= RANK[b] ? a : b);
export const acrOf = (amr: readonly string[]) => ACR[levelOf(amr)];
/** Signed in with Google and nothing else: Google may not have asked for anything, so this proves nothing about "now". */
export const onlyGoogle = (amr: readonly string[]) => amr.length > 0 && amr.every((a) => a === "fed");
/** The highest level an RP asks for in `acr_values` (unknown values are ignored). */
export const requestedLevel = (acrValues: string | undefined): Level =>
  (Object.keys(ACR) as Level[]).filter((l) => (acrValues ?? "").split(" ").includes(ACR[l])).reduce(maxLevel, "password");

/** Second factors a user has enrolled (unconfirmed TOTP does not count). */
export type Factors = { passkeys: number; totp: boolean };
export const hasFactor = (f: Factors) => f.passkeys > 0 || f.totp;
/** To add or remove a factor, the session must have proven the strongest factor the user already has. */
export const manageLevel = (f: Factors): Level => (f.passkeys > 0 ? "phr" : f.totp ? "mfa" : "password");
/** ...or used a recovery code: that is what they are for (replacing a lost factor). */
export const usedRecovery = (amr: readonly string[]) => amr.includes("rec");
/** Where a step-up goes after enrolling the user's first factor: the page that shows the recovery codes once. */
export const recoveryCodesPage = (returnTo = "/") => `/login/recovery-codes?return_to=${encodeURIComponent(returnTo)}`;
export const canManageFactors = (amr: readonly string[], f: Factors) => usedRecovery(amr) || atLeast(amr, manageLevel(f));
