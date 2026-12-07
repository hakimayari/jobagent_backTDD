import type { FoundJob } from '../domain/job';
import { JOB_BOARD_DOMAINS } from '../domain/job-source-policy';
import type { JobExtractionPort } from './ports/job-extraction.port';
import type { JobFinderPort } from './ports/job-finder.port';
import type { JobSearchPort } from './ports/job-search.port';

export class JobResearchService implements JobFinderPort {
  constructor(
    private readonly search: JobSearchPort,
    private readonly extraction: JobExtractionPort,
  ) {}

  async findJobs(title: string, location: string): Promise<FoundJob[]> {
    const queries = [
      {
        query: `"${title}" "${location}" emploi recrutement carrière careers jobs`,
      },
      {
        query: `"${title}" "${location}" offre emploi recrutement`,
        includeDomains: JOB_BOARD_DOMAINS,
      },
    ];
    const resultSets = await Promise.all(
      queries.map(({ query, includeDomains }) => this.search.search(query, includeDomains)),
    );
    const sources = [...new Map(resultSets.flat().map((source) => [source.url, source])).values()];
    if (sources.length === 0) return [];
    return this.extraction.extractJobs(title, location, sources);
  }
}
