/** `activate`: the account has no password yet. `reset`: it has one. */
export type LinkKind = "activate" | "reset";
export type PasswordLink = { id: string; token: string; kind: LinkKind; expiresAt: Date };

/** Password credentials, and the one-time links that set one. */
export interface CredentialsService {
  setPassword(userId: string, password: string): Promise<void>;
  /** userId null = unknown account: still burns a hash verification so timing doesn't reveal existence. */
  verifyPassword(userId: string | null, password: string): Promise<boolean>;
  hasPassword(userId: string): Promise<boolean>;
  /** false: the account still waits for the person: no password and no Google account connected */
  activated(userId: string): Promise<boolean>;
  /** A link for staff to send or hand over (activation: 7 days, reset: 24 hours). 409 for a suspended or service account. */
  createLink(userId: string): Promise<PasswordLink>;
  /** A link the person asked for (1 hour), or why there is none (for the log only: the person always gets the same answer). */
  createSelfLink(
    email: string,
  ): Promise<(PasswordLink & { userId: string; email: string }) | { skipped: "no_active_account" | "asked_minutes_ago"; userId?: string }>;
  /** Spends every unused link of the person. */
  revokeLinks(userId: string): Promise<void>;
  /** The link went out by email and nobody else saw it: using it proves the address. */
  markEmailed(linkId: string): Promise<void>;
  /** 410 when the link is unknown, used or expired, or the account is suspended. */
  previewLink(token: string): Promise<{ email: string; name: string; kind: LinkKind }>;
  /** Sets the password and spends every link of the person. Sessions are the caller's to end. */
  /**
   * `onFirstProof` runs, before anything is final, when the link is the first proof that the address is theirs: whoever
   * held the account until then never proved it.
   */
  redeemLink(token: string, password: string, onFirstProof: (userId: string) => Promise<void>): Promise<{ userId: string; kind: LinkKind }>;
}
