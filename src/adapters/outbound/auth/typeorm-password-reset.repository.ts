import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { PasswordResetRepositoryPort } from '../../../application/ports/password-reset-repository.port';
import { PasswordResetEntity } from '../persistence/typeorm.entities';

@Injectable()
export class TypeOrmPasswordResetRepository implements PasswordResetRepositoryPort {
  constructor(
    @InjectRepository(PasswordResetEntity)
    private readonly repository: Repository<PasswordResetEntity>,
  ) {}

  async saveForUser(userId: number, tokenHash: string, expiresAt: Date): Promise<boolean> {
    const rows = await this.repository.query(`
      INSERT INTO "admin_password_reset" ("adminUserId", "tokenHash", "expiresAt", "consumedAt", "createdAt")
      VALUES ($1, $2, $3, NULL, now())
      ON CONFLICT ("adminUserId") DO UPDATE
      SET "tokenHash" = EXCLUDED."tokenHash",
          "expiresAt" = EXCLUDED."expiresAt",
          "consumedAt" = NULL,
          "createdAt" = now()
      WHERE "admin_password_reset"."createdAt" <= now() - INTERVAL '1 minute'
      RETURNING "id"
    `, [userId, tokenHash, expiresAt]);
    return rows.length > 0;
  }

  async findActiveUserId(tokenHash: string, now: Date): Promise<number | null> {
    const reset = await this.repository.createQueryBuilder('reset')
      .where('reset.tokenHash = :tokenHash', { tokenHash })
      .andWhere('reset.consumedAt IS NULL')
      .andWhere('reset.expiresAt > :now', { now })
      .getOne();
    return reset?.adminUserId ?? null;
  }

  async consume(tokenHash: string, now: Date): Promise<number | null> {
    const result = await this.repository.createQueryBuilder()
      .update(PasswordResetEntity)
      .set({ consumedAt: now })
      .where('"tokenHash" = :tokenHash AND "consumedAt" IS NULL AND "expiresAt" > :now', { tokenHash, now })
      .returning('"adminUserId"')
      .execute();
    if (result.affected !== 1) return null;
    return Number(result.raw[0].adminUserId);
  }
}
