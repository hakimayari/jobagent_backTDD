import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JobSearchPort } from '../../../application/ports/job-search.port';
import { BLOCKED_SOCIAL_DOMAINS, isAllowedJobUrl } from '../../../domain/job-source-policy';
import { JobSource } from '../../../domain/job-source';

interface TavilySearchPayload {
  results?: unknown;
}

export async function searchTavily(
  apiKey: string,
  query: string,
  fetcher: typeof fetch = fetch,
  includeDomains?: string[],
): Promise<JobSource[]> {
  const response = await fetcher('https://api.tavily.com/search', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      api_key: apiKey,
      query,
      search_depth: 'advanced',
      topic: 'general',
      max_results: 10,
      include_raw_content: true,
      country: 'france',
      language: 'fr',
      exclude_domains: BLOCKED_SOCIAL_DOMAINS,
      ...(includeDomains?.length ? { include_domains: includeDomains } : {}),
    }),
  });


  if (!response.ok) {
    throw new Error(`Tavily search failed (${response.status}).`);
  }

  const payload = await response.json() as TavilySearchPayload;
  if (!Array.isArray(payload.results)) {
    throw new Error('Tavily response does not contain a results array.');
  }



  const seen = new Set<string>();
  const sources: JobSource[] = [];

  console.log('payload.results',payload.results)
  for (const result of payload.results) {
    if (!result || typeof result !== 'object') continue;
    const item = result as Record<string, unknown>;
    if (typeof item.title !== 'string' || typeof item.url !== 'string'
      || !isAllowedJobUrl(item.url) || seen.has(item.url)) {
      continue;
    }

    const content = typeof item.raw_content === 'string'
      ? item.raw_content
      : typeof item.content === 'string' ? item.content : '';
    if (!content.trim()) continue;

    seen.add(item.url);
    sources.push({
      title: item.title.slice(0, 250),
      url: item.url,
      content: content.slice(0, 6000),
    });
  }
  return sources;
}

@Injectable()
export class TavilySearchAdapter implements JobSearchPort {
  private readonly apiKey: string;

  constructor(config: ConfigService) {
    const apiKey = config.get<string>('TAVILY_API_KEY');
    if (!apiKey) throw new Error('TAVILY_API_KEY is required.');
    this.apiKey = apiKey;
  }

  search(query: string, includeDomains?: string[]): Promise<JobSource[]> {
    return searchTavily(this.apiKey, query, fetch, includeDomains);
  }
}
