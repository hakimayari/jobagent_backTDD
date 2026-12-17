import { createHash, randomBytes } from 'node:crypto';
import type { AdminUserRepositoryPort } from './ports/admin-user-repository.port';
import type { ApplicationLoggerPort } from './ports/application-logger.port';
import type { EmailSenderPort } from './ports/email-sender.port';
import type { PasswordHasherPort } from './ports/password-hasher.port';
import type { PasswordResetRepositoryPort } from './ports/password-reset-repository.port';

const RESET_TOKEN_TTL_MS = 15 * 60 * 1000;

export class PasswordResetService {
  constructor(
    private readonly users: AdminUserRepositoryPort,
    private readonly resetTokens: PasswordResetRepositoryPort,
    private readonly passwords: PasswordHasherPort,
    private readonly email: EmailSenderPort,
    private readonly logger: ApplicationLoggerPort,
    private readonly frontendUrl: string,
    private readonly now: () => Date = () => new Date(),
  ) {}

  async requestPasswordReset(email: string): Promise<void> {
    const user = await this.users.findByEmail(email.trim().toLowerCase());
    if (!user) return;

    const token = randomBytes(32).toString('base64url');
    const tokenHash = this.hashToken(token);
    const expiresAt = new Date(this.now().getTime() + RESET_TOKEN_TTL_MS);
    const saved = await this.resetTokens.saveForUser(user.id, tokenHash, expiresAt);
    if (!saved) return;

    const resetUrl = new URL('/reset-password', this.frontendUrl);
    resetUrl.hash = new URLSearchParams({ token }).toString();
    try {
      await this.email.sendPasswordReset(user.email, resetUrl.toString());
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      this.logger.error(`Password-reset email delivery failed: ${message}`);
    }
  }

  async completePasswordReset(token: string, newPassword: string): Promise<boolean> {
    const tokenHash = this.hashToken(token);
    const now = this.now();
    const userId = await this.resetTokens.findActiveUserId(tokenHash, now);
    if (userId === null) return false;

    const passwordHash = await this.passwords.hash(newPassword);
    const consumedUserId = await this.resetTokens.consume(tokenHash, this.now());
    if (consumedUserId !== userId) return false;

    await this.users.updatePasswordHash(userId, passwordHash);
    return true;
  }

  private hashToken(token: string): string {
    return createHash('sha256').update(token).digest('hex');
  }
}
