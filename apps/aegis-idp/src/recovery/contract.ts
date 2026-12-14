/** Single-use recovery codes: the way back in when every second factor is lost. Stored hashed; shown once. */
export interface RecoveryCodesService {
  /** Unused codes left. */
  remaining(userId: string): Promise<number>;
  /** Replaces every code of the user with a new set and returns it (the only time the codes are visible). */
  generate(userId: string): Promise<string[]>;
  /** Consumes one code. Throws recovery_failed when it is wrong or already used. */
  use(userId: string, code: string): Promise<void>;
  removeAll(userId: string): Promise<void>;
}
