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
    return row ? {
      id: row.id,
      email: row.email,
      passwordHash: row.passwordHash,
      sessionVersion: row.sessionVersion,
    } : null;
  }

  async updatePasswordHash(id: number, passwordHash: string): Promise<void> {
    const result = await this.repository.createQueryBuilder()
      .update(AdminUserEntity)
      .set({ passwordHash, sessionVersion: () => '"sessionVersion" + 1' })
      .where('id = :id', { id })
      .execute();
    if (!result.affected) throw new Error('Impossible de mettre à jour le mot de passe administrateur.');
  }

  async findSessionVersion(id: number): Promise<number | null> {
    const row = await this.repository.findOne({
      where: { id },
      select: { id: true, sessionVersion: true },
    });
    return row?.sessionVersion ?? null;
  }
}
