/** What an authenticator app needs: the otpauth:// URI (as a QR code SVG too) and the base32 secret for manual entry. */
export type TotpSetup = { secret: string; uri: string; qrSvg: string };

/** Authenticator apps (TOTP, RFC 6238). One per user; codes are single use; repeated wrong codes lock it for a while. */
export interface TotpService {
  /** A confirmed authenticator (pending enrollments do not count). */
  enabled(userId: string): Promise<boolean>;
  /** Starts (or restarts) an enrollment bound to this session. 409 when one is already enrolled. */
  setup(user: { id: string; email: string }, sessionId: string): Promise<TotpSetup>;
  /** Confirms the enrollment started in this session with its first code. Throws totp_failed / totp_locked. */
  confirm(bind: { userId: string; sessionId: string }, code: string): Promise<void>;
  /** Checks a code of the enrolled authenticator. Throws totp_failed / totp_locked. */
  verify(userId: string, code: string): Promise<void>;
  remove(userId: string): Promise<void>;
}
