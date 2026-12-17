export interface PasswordResetRepositoryPort {
  saveForUser(userId: number, tokenHash: string, expiresAt: Date): Promise<boolean>;
  findActiveUserId(tokenHash: string, now: Date): Promise<number | null>;
  consume(tokenHash: string, now: Date): Promise<number | null>;
}
