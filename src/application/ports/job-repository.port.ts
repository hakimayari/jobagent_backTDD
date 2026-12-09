import { DashboardStats, FoundJob, Job, JobPage } from '../../domain/job';

export interface JobRepositoryPort {
  saveIfNew(searchId: number, job: FoundJob): Promise<void>;
  findAll(searchId: number): Promise<Job[]>;
  findPage(page: number, limit: number, appliedOnly?: boolean): Promise<JobPage>;
  getDashboardStats(): Promise<DashboardStats>;
  updateApplicationStatus(id: number, appliedAt: Date | null): Promise<Job | null>;
  updateRejectionStatus(id: number, rejectedAt: Date | null): Promise<Job | null>;
}
