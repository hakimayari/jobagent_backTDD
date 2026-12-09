import { DashboardStats, FoundJob, Job, JobPage } from '../domain/job';
import { Search } from '../domain/search';
import { ApplicationLoggerPort } from './ports/application-logger.port';
import { JobFinderPort } from './ports/job-finder.port';
import { JobRepositoryPort } from './ports/job-repository.port';
import { SearchRepositoryPort } from './ports/search-repository.port';

export class SearchApplicationService {
  constructor(
    private readonly searches: SearchRepositoryPort,
    private readonly jobs: JobRepositoryPort,
    private readonly finder: JobFinderPort,
    private readonly logger: ApplicationLoggerPort,
  ) {}

  listSearches(): Promise<Search[]> {
    return this.searches.findAll();
  }

  async createSearch(title: string, location: string): Promise<Search | null> {
    const normalizedTitle = title.trim();
    const normalizedLocation = location.trim();
    let search = await this.searches.findByTitleAndLocation(normalizedTitle, normalizedLocation);

    if (!search) {
      search = await this.searches.create(normalizedTitle, normalizedLocation);
    }

    await this.startSearch(search.id);
    return (await this.searches.findById(search.id)) ?? search;
  }

  async startSearch(id: number): Promise<Search | null> {
    if (await this.searches.markRunning(id)) {
      void this.execute(id).catch((error: unknown) => {
        this.logger.error(`Impossible de terminer la recherche ${id}: ${this.errorMessage(error)}`);
      });
    }
    return this.searches.findById(id);
  }

  async runSearch(id: number): Promise<void> {
    if (await this.searches.markRunning(id)) {
      await this.execute(id);
    }
  }

  listJobs(searchId: number): Promise<Job[]> {
    return this.jobs.findAll(searchId);
  }

  listAllJobsPage(page: number, limit: number, appliedOnly = false): Promise<JobPage> {
    return this.jobs.findPage(page, limit, appliedOnly);
  }

  getDashboardStats(): Promise<DashboardStats> {
    return this.jobs.getDashboardStats();
  }

  setJobApplicationStatus(id: number, applied: boolean): Promise<Job | null> {
    return this.jobs.updateApplicationStatus(id, applied ? new Date() : null);
  }

  setJobRejectionStatus(id: number, rejected: boolean): Promise<Job | null> {
    return this.jobs.updateRejectionStatus(id, rejected ? new Date() : null);
  }

  deleteSearch(id: number): Promise<void> {
    return this.searches.delete(id);
  }

  async runDaily(): Promise<void> {
    const searches = await this.searches.findAll();
    this.logger.log(`Lancement quotidien : ${searches.length} recherche(s)`);
    for (const search of searches) {
      await this.runSearch(search.id);
    }
  }

  recoverInterruptedSearches(): Promise<void> {
    return this.searches.resetRunning();
  }

  private async execute(id: number): Promise<void> {
    const search = await this.searches.findById(id);
    if (!search) return;

    try {
      this.logger.log(`Recherche « ${search.title} » à ${search.location}`);
      const found = await this.finder.findJobs(
        search.title.toLowerCase(),
        search.location.toLowerCase(),
      );
      await this.saveUniqueJobs(id, found);
      await this.searches.markCompleted(id, new Date());
      this.logger.log(`${found.length} offres traitées pour la recherche ${id}`);
    } catch (error: unknown) {
      const message = this.errorMessage(error);
      await this.searches.markFailed(id, new Date(), message);
      this.logger.error(message);
    }
  }

  private async saveUniqueJobs(searchId: number, found: FoundJob[]): Promise<void> {
    const seen = new Set<string>();
    for (const job of found) {
      const key = [
        job.url,
        job.title.trim().toLowerCase(),
        job.company.trim().toLowerCase(),
      ].join('|');
      if (seen.has(key)) continue;
      seen.add(key);
      await this.jobs.saveIfNew(searchId, job);
    }
  }

  private errorMessage(error: unknown): string {
    return error instanceof Error ? error.message : String(error);
  }
}
