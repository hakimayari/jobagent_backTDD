import { FoundJob, Job } from '../../domain/job';

export interface JobRepositoryPort {
  saveIfNew(searchId: number, job: FoundJob): Promise<void>;
  findAll(searchId?: number): Promise<Job[]>;
  updateApplicationStatus(id: number, appliedAt: Date | null): Promise<Job | null>;
  updateRejectionStatus(id: number, rejectedAt: Date | null): Promise<Job | null>;
}
