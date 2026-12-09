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

export interface JobPage {
  items: Job[];
  total: number | null;
  page: number;
  limit: number;
  totalPages: number | null;
}

export interface DashboardSearchStats {
  searchId: number;
  title: string;
  location: string;
  totalOffers: number;
  appliedOffers: number;
  rejectedOffers: number;
  waitingOffers: number;
  notAppliedOffers: number;
}

export interface DashboardStats {
  totalOffers: number;
  appliedOffers: number;
  rejectedOffers: number;
  waitingOffers: number;
  notAppliedOffers: number;
  rejectionRate: number;
  bySearch: DashboardSearchStats[];
}
