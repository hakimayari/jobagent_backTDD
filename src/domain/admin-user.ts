export interface AdminUser {
  id: number;
  email: string;
  passwordHash: string;
  sessionVersion: number;
}

export interface AuthenticatedAdmin {
  id: number;
  email: string;
}
