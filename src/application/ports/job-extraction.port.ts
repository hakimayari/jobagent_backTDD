import { FoundJob } from '../../domain/job';
import { JobSource } from '../../domain/job-source';

export interface JobExtractionPort {
  extractJobs(title: string, location: string, sources: JobSource[]): Promise<FoundJob[]>;
}
