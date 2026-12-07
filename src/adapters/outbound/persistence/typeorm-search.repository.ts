import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { ILike, Repository } from 'typeorm';
import { SearchRepositoryPort } from '../../../application/ports/search-repository.port';
import { Search } from '../../../domain/search';
import { SearchEntity } from './typeorm.entities';

@Injectable()
export class TypeOrmSearchRepository implements SearchRepositoryPort {
  constructor(
    @InjectRepository(SearchEntity)
    private readonly repository: Repository<SearchEntity>,
  ) {}

  async findAll(): Promise<Search[]> {
    return (await this.repository.find({ order: { createdAt: 'DESC' } })).map((row) => this.toDomain(row));
  }

  async findById(id: number): Promise<Search | null> {
    const row = await this.repository.findOneBy({ id });
    return row ? this.toDomain(row) : null;
  }

  async findByTitleAndLocation(title: string, location: string): Promise<Search | null> {
    const row = await this.repository.findOneBy({
      title: ILike(title),
      location: ILike(location),
    });
    return row ? this.toDomain(row) : null;
  }

  async create(title: string, location: string): Promise<Search> {
    const row = await this.repository.save(this.repository.create({ title, location }));
    return this.toDomain(row);
  }

  async markRunning(id: number): Promise<boolean> {
    const result = await this.repository.createQueryBuilder()
      .update(SearchEntity)
      .set({ status: 'running', lastError: null })
      .where('id = :id AND status != :status', { id, status: 'running' })
      .execute();
    return !!result.affected;
  }

  async markCompleted(id: number, at: Date): Promise<void> {
    await this.repository.update(id, { status: 'idle', lastRunAt: at });
  }

  async markFailed(id: number, at: Date, message: string): Promise<void> {
    await this.repository.update(id, { status: 'error', lastRunAt: at, lastError: message });
  }

  async delete(id: number): Promise<void> {
    await this.repository.manager.transaction(async (manager) => {
      await manager.query(`
        UPDATE "job_entity" AS job
        SET "searchId" = (
          SELECT link."searchId"
          FROM "job_searches" AS link
          WHERE link."jobId" = job."id" AND link."searchId" <> $1
          ORDER BY link."searchId"
          LIMIT 1
        )
        WHERE job."searchId" = $1
          AND EXISTS (
            SELECT 1
            FROM "job_searches" AS link
            WHERE link."jobId" = job."id" AND link."searchId" <> $1
          )
      `, [id]);
      await manager.delete(SearchEntity, id);
    });
  }

  async resetRunning(): Promise<void> {
    await this.repository.update({ status: 'running' }, { status: 'idle' });
  }

  private toDomain(row: SearchEntity): Search {
    return {
      id: row.id,
      title: row.title,
      location: row.location,
      status: row.status,
      lastRunAt: row.lastRunAt,
      lastError: row.lastError,
      createdAt: row.createdAt,
    };
  }
}
