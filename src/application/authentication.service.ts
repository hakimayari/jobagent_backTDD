import { Inject, Injectable } from '@nestjs/common';
import { AdminUserRepositoryPort } from './ports/admin-user-repository.port';
import { PasswordHasherPort } from './ports/password-hasher.port';
import { ADMIN_USER_REPOSITORY, PASSWORD_HASHER } from './ports/injection-tokens';

@Injectable()
export class AuthenticationService {
  constructor(
    @Inject(ADMIN_USER_REPOSITORY)
    private readonly users: AdminUserRepositoryPort,
    @Inject(PASSWORD_HASHER)
    private readonly passwords: PasswordHasherPort,
  ) {}

  async authenticate(email: string, password: string): Promise<{ id: number; email: string; sessionVersion: number } | null> {
    const user = await this.users.findByEmail(email.trim().toLowerCase());
    if (!user || !(await this.passwords.compare(password, user.passwordHash))) return null;
    return { id: user.id, email: user.email, sessionVersion: user.sessionVersion };
  }
}
