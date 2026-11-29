// Shared types for the SuperAndes ERP backend responses.

export type UserRole = 'ADMIN' | 'MANAGER' | 'CASHIER' | 'BUYER';

export interface AuthUser {
  id: number;
  name: string;
  email: string;
  role: UserRole;
  branchId: number | null;
  isActive?: boolean;
}

export interface LoginResponse {
  accessToken: string;
  tokenType: 'Bearer';
  expiresIn: number;
  user: AuthUser;
}

export interface MeResponse {
  id: number;
  name: string;
  email: string;
  role: UserRole;
  branchId: number | null;
}

export interface ApiErrorBody {
  error: {
    codigo: string;
    mensaje: string;
    campo: string | null;
  };
}

export interface Paginated<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}
