import { Search } from '../../domain/search';

export interface SearchRepositoryPort {
  findAll(): Promise<Search[]>;
  findById(id: number): Promise<Search | null>;
  findByTitleAndLocation(title: string, location: string): Promise<Search | null>;
  create(title: string, location: string): Promise<Search>;
  markRunning(id: number): Promise<boolean>;
  markCompleted(id: number, at: Date): Promise<void>;
  markFailed(id: number, at: Date, message: string): Promise<void>;
  delete(id: number): Promise<void>;
  resetRunning(): Promise<void>;
}
