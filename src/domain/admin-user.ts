export interface AdminUser {
  id: number;
  email: string;
  passwordHash: string;
}

export interface AuthenticatedAdmin {
  id: number;
  email: string;
}
