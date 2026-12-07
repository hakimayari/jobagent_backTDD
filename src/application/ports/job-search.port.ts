import { JobSource } from '../../domain/job-source';

export interface JobSearchPort {
  search(query: string, includeDomains?: string[]): Promise<JobSource[]>;
}
