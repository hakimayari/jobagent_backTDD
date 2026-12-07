import { FoundJob } from '../../domain/job';

export interface JobFinderPort {
  findJobs(title: string, location: string): Promise<FoundJob[]>;
}
