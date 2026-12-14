/** Password credentials. */
export interface CredentialsService {
  setPassword(userId: string, password: string): Promise<void>;
  /** userId null = unknown account: still burns a hash verification so timing doesn't reveal existence. */
  verifyPassword(userId: string | null, password: string): Promise<boolean>;
}
