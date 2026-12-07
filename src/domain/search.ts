export type SearchStatus = 'idle' | 'running' | 'error';

export interface Search {
  id: number;
  title: string;
  location: string;
  status: SearchStatus;
  lastRunAt: Date | null;
  lastError: string | null;
  createdAt: Date;
}
