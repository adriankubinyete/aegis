/** rows deleted, by kind */
export type Purged = Record<
  | "sessions"
  | "consoleCodes"
  | "codes"
  | "refreshTokens"
  | "refreshFamilies"
  | "passwordLinks"
  | "invitationLinks"
  | "googleSignIns"
  | "loginAttempts",
  number
>;

/** Deletes what expired or ended more than 30 days ago. Never the audit, invitations, accounts or anything still usable. */
export interface MaintenanceService {
  purge(): Promise<Purged>;
  /** now and every hour */
  start(): void;
  stop(): Promise<void>;
}
