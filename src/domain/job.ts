export interface FoundJob {
  title: string;
  company: string;
  location?: string;
  url: string;
  description?: string;
  contract?: string;
}

export interface Job extends FoundJob {
  id: number;
  searchId: number;
  searchIds: number[];
  foundAt: Date;
  appliedAt: Date | null;
  rejectedAt: Date | null;
}
