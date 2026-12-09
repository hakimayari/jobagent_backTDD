import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { JobRepositoryPort } from '../../../application/ports/job-repository.port';
import { DashboardStats, FoundJob, Job, JobPage } from '../../../domain/job';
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

  async findAll(searchId: number): Promise<Job[]> {
    if (!Number.isInteger(searchId) || searchId < 1) {
      throw new Error('Un identifiant de recherche valide est requis.');
    }

    const query = this.repository.createQueryBuilder('job')
      .leftJoinAndSelect('job.searches', 'allSearches')
      .innerJoin('job.searches', 'matchingSearches', 'matchingSearches.id = :searchId', { searchId })
      .orderBy('job.foundAt', 'DESC')
      .take(500);
    const rows = await query.getMany();
    return rows.map((row) => this.toDomain(row));
  }

  async findPage(page: number, limit: number, appliedOnly = false): Promise<JobPage> {
    const query = this.repository.createQueryBuilder('job')
      .leftJoinAndSelect('job.searches', 'allSearches');
    if (appliedOnly) query.where('job.appliedAt IS NOT NULL');
    query.orderBy('job.foundAt', 'DESC')
      .addOrderBy('job.id', 'DESC')
      .skip((page - 1) * limit)
      .take(limit);

    let rows: JobEntity[];
    let total: number | null = null;
    if (page === 1) {
      [rows, total] = await query.getManyAndCount();
    } else {
      rows = await query.getMany();
    }

    return {
      items: rows.map((row) => this.toDomain(row)),
      total,
      page,
      limit,
      totalPages: total === null ? null : Math.max(1, Math.ceil(total / limit)),
    };
  }

  async getDashboardStats(): Promise<DashboardStats> {
    const [totalsRows, searchRows] = await Promise.all([
      this.repository.query(`
        SELECT
          COUNT(*) AS "totalOffers",
          COUNT(*) FILTER (WHERE "appliedAt" IS NOT NULL) AS "appliedOffers",
          COUNT(*) FILTER (
            WHERE "appliedAt" IS NOT NULL AND "rejectedAt" IS NOT NULL
          ) AS "rejectedOffers"
        FROM "job_entity"
      `),
      this.repository.query(`
        WITH job_search_pairs AS (
          SELECT "id" AS "jobId", "searchId" FROM "job_entity"
          UNION
          SELECT "jobId", "searchId" FROM "job_searches"
        )
        SELECT
          search.id AS "searchId",
          search.title AS title,
          search.location AS location,
          COUNT(job.id) AS "totalOffers",
          COUNT(job.id) FILTER (WHERE job."appliedAt" IS NOT NULL) AS "appliedOffers",
          COUNT(job.id) FILTER (
            WHERE job."appliedAt" IS NOT NULL AND job."rejectedAt" IS NOT NULL
          ) AS "rejectedOffers"
        FROM "search_entity" AS search
        LEFT JOIN job_search_pairs ON job_search_pairs."searchId" = search.id
        LEFT JOIN "job_entity" AS job ON job.id = job_search_pairs."jobId"
        GROUP BY search.id, search.title, search.location
        ORDER BY COUNT(job.id) DESC, search.id ASC
      `),
    ]);

    const totals = totalsRows[0] ?? {};
    const totalOffers = Number(totals.totalOffers ?? 0);
    const appliedOffers = Number(totals.appliedOffers ?? 0);
    const rejectedOffers = Number(totals.rejectedOffers ?? 0);
    const bySearch = searchRows.map((row) => {
      const searchTotal = Number(row.totalOffers);
      const searchApplied = Number(row.appliedOffers);
      const searchRejected = Number(row.rejectedOffers);
      return {
        searchId: Number(row.searchId),
        title: row.title,
        location: row.location,
        totalOffers: searchTotal,
        appliedOffers: searchApplied,
        rejectedOffers: searchRejected,
        waitingOffers: searchApplied - searchRejected,
        notAppliedOffers: searchTotal - searchApplied,
      };
    });

    return {
      totalOffers,
      appliedOffers,
      rejectedOffers,
      waitingOffers: appliedOffers - rejectedOffers,
      notAppliedOffers: totalOffers - appliedOffers,
      rejectionRate: appliedOffers === 0 ? 0 : Math.round((rejectedOffers / appliedOffers) * 100),
      bySearch,
    };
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
