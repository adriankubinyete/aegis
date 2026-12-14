import type {
  AuthenticationResponseJSON,
  PublicKeyCredentialCreationOptionsJSON,
  PublicKeyCredentialRequestOptionsJSON,
  RegistrationResponseJSON,
} from "@simplewebauthn/server";

/** Options JSON for PublicKeyCredential.parse*OptionsFromJSON (plain object, so it serializes as-is). */
export type CreationOptions = PublicKeyCredentialCreationOptionsJSON & Record<string, unknown>;
export type RequestOptions = PublicKeyCredentialRequestOptionsJSON & Record<string, unknown>;

export type PasskeyView = { id: string; label: string; deviceType: string; backedUp: boolean; createdAt: Date; lastUsedAt: Date | null };
/** A ceremony started for a signed-in user is bound to that user and session. */
export type CeremonyBinding = { userId: string; sessionId: string };

/** WebAuthn ceremonies and the passkey store. Challenges are server-side, single use, 5 minutes. */
export interface PasskeysService {
  count(userId: string): Promise<number>;
  list(userId: string): Promise<PasskeyView[]>;
  rename(userId: string, id: string, label: string): Promise<PasskeyView>;
  remove(userId: string, id: string): Promise<void>;
  removeAll(userId: string): Promise<void>;
  registrationOptions(user: { id: string; email: string; name: string }, sessionId: string): Promise<CreationOptions>;
  register(bind: CeremonyBinding, response: RegistrationResponseJSON, label: string): Promise<PasskeyView>;
  authenticationOptions(kind: "login" | "stepup", bind?: CeremonyBinding): Promise<RequestOptions>;
  /** Returns the authenticated user id, or throws passkey_failed. */
  authenticate(kind: "login" | "stepup", response: AuthenticationResponseJSON, bind?: CeremonyBinding): Promise<string>;
}
