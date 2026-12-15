import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { AdminUserRepositoryPort } from '../../../application/ports/admin-user-repository.port';
import { AdminUser } from '../../../domain/admin-user';
import { AdminUserEntity } from './typeorm.entities';

@Injectable()
export class TypeOrmAdminUserRepository implements AdminUserRepositoryPort {
  constructor(
    @InjectRepository(AdminUserEntity)
    private readonly repository: Repository<AdminUserEntity>,
  ) {}

  async findByEmail(email: string): Promise<AdminUser | null> {
    const row = await this.repository.findOneBy({ email });
    return row ? { id: row.id, email: row.email, passwordHash: row.passwordHash } : null;
  }
}
