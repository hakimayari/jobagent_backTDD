import { AdminUser } from '../../domain/admin-user';

export interface AdminUserRepositoryPort {
  findByEmail(email: string): Promise<AdminUser | null>;
  updatePasswordHash(id: number, passwordHash: string): Promise<void>;
  findSessionVersion(id: number): Promise<number | null>;
}
