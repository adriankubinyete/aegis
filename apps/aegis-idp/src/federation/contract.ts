/** Who Google says the person is. */
export type GoogleProfile = {
  /** the only stable identifier: an address can change hands */
  subject: string;
  email: string;
  /** Google answers for this address today (Gmail or Workspace), not only when the account was made */
  authoritative: boolean;
};
/** The two calls to Google; tests put a fake one here. */
export interface GoogleClient {
  authorizeUrl(p: { state: string; nonce: string; challenge: string }): string;
  /** throws when the code or the id_token is not good */
  exchange(p: { code: string; verifier: string; nonce: string }): Promise<GoogleProfile>;
}

export type Started = { url: string; state: string; expiresAt: Date };
export type Refusal =
  /** the answer is not for this browser, is old, or Google refused it */
  | "failed"
  /** the person gave up at Google */
  | "canceled"
  /** no account with this address (or a suspended one): Aegis has no open sign-up */
  | "unknown"
  /** the account is connected to another Google account, or this Google account to another person */
  | "taken";
export type Finished =
  | { kind: "login"; userId: string; linked: boolean; returnTo: string }
  /** same address, but nobody proved yet that the account is theirs: the password does, once */
  | { kind: "confirm"; state: string; expiresAt: Date; returnTo: string }
  | { kind: "linked"; userId: string; returnTo: string }
  | { kind: "refused"; reason: Refusal; purpose: "login" | "link"; returnTo: string };

/**
 * Sign-in with Google, for people who already have an account. `state` also goes in a cookie: the answer is only good
 * in the browser that asked.
 */
export interface FederationService {
  /** false: GOOGLE_CLIENT_ID is not set */
  readonly enabled: boolean;
  start(i: { returnTo: string; linkUserId?: string }): Promise<Started>;
  finish(i: { state?: string; cookie?: string; code?: string; error?: string; sessionUserId: string | null }): Promise<Finished>;
  /** the account waiting for its password before Google is connected, or null */
  pending(cookie: string | undefined): Promise<{ userId: string; email: string } | null>;
  /** the password was right: connects. false: nothing was waiting for this person */
  confirm(cookie: string | undefined, userId: string): Promise<boolean>;
  of(userId: string): Promise<{ email: string; createdAt: Date } | null>;
  unlink(userId: string): Promise<boolean>;
}
