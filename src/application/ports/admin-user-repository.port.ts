import { AdminUser } from '../../domain/admin-user';

export interface AdminUserRepositoryPort {
  findByEmail(email: string): Promise<AdminUser | null>;
}
