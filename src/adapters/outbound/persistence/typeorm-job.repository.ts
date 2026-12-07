import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { JobRepositoryPort } from '../../../application/ports/job-repository.port';
import { FoundJob, Job } from '../../../domain/job';
import { JobEntity } from './typeorm.entities';

@Injectable()
export class TypeOrmJobRepository implements JobRepositoryPort {
  constructor(
    @InjectRepository(JobEntity)
    private readonly repository: Repository<JobEntity>,
  ) {}

  async saveIfNew(searchId: number, job: FoundJob): Promise<void> {
    await this.repository.createQueryBuilder()
      .insert()
      .into(JobEntity)
      .values({ ...job, searchId })
      .orIgnore()
      .execute();

    const saved = await this.repository.findOneBy({
      url: job.url,
      title: job.title,
      company: job.company,
    });
    if (!saved) {
      throw new Error('Impossible de retrouver l’offre après sa sauvegarde.');
    }

    await this.repository.createQueryBuilder()
      .insert()
      .into('job_searches')
      .values({ jobId: saved.id, searchId })
      .orIgnore()
      .execute();
  }

  async findAll(searchId?: number): Promise<Job[]> {
    const query = this.repository.createQueryBuilder('job')
      .leftJoinAndSelect('job.searches', 'allSearches')
      .orderBy('job.foundAt', 'DESC');
    if (searchId !== undefined) {
      query
        .innerJoin('job.searches', 'matchingSearches', 'matchingSearches.id = :searchId', { searchId })
        .take(500);
    }
    const rows = await query.getMany();
    return rows.map((row) => this.toDomain(row));
  }

  async updateApplicationStatus(id: number, appliedAt: Date | null): Promise<Job | null> {
    const result = await this.repository.update(id, { appliedAt, rejectedAt: null });
    if (!result.affected) return null;
    const row = await this.findById(id);
    return row ? this.toDomain(row) : null;
  }

  async updateRejectionStatus(id: number, rejectedAt: Date | null): Promise<Job | null> {
    const result = await this.repository.createQueryBuilder()
      .update(JobEntity)
      .set({ rejectedAt })
      .where('id = :id AND "appliedAt" IS NOT NULL', { id })
      .execute();
    if (!result.affected) return null;
    const row = await this.findById(id);
    return row ? this.toDomain(row) : null;
  }

  private findById(id: number): Promise<JobEntity | null> {
    return this.repository.findOne({ where: { id }, relations: { searches: true } });
  }

  private toDomain(row: JobEntity): Job {
    const searchIds = [...new Set([row.searchId, ...(row.searches ?? []).map((search) => search.id)])];
    return {
      id: row.id,
      title: row.title,
      company: row.company,
      location: row.location,
      contract: row.contract,
      description: row.description,
      url: row.url,
      searchId: row.searchId,
      searchIds,
      foundAt: row.foundAt,
      appliedAt: row.appliedAt,
      rejectedAt: row.rejectedAt,
    };
  }
}
