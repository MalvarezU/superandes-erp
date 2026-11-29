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

export interface Branch {
  id: number;
  name: string;
  city: string;
  isActive: boolean;
}

export interface Category {
  id: number;
  name: string;
  isActive: boolean;
}

export interface Product {
  id: number;
  sku: string;
  name: string;
  categoryId: number;
  salePrice: number;
  cost: number;
  minStock: number;
  isActive: boolean;
  category: { id: number; name: string };
  createdAt: string;
  updatedAt: string;
}

export interface ProductListResponse {
  items: Product[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

export interface ProductFormValues {
  sku: string;
  name: string;
  categoryId: number;
  salePrice: number;
  cost: number;
  minStock: number;
}

export interface InventoryStock {
  id: number;
  productId: number;
  branchId: number;
  quantity: number;
  status: 'normal' | 'bajo' | 'agotado';
  minStock: number;
  product: {
    id: number;
    sku: string;
    name: string;
    salePrice: number;
    cost: number;
    isActive: boolean;
  };
  category: { id: number; name: string };
  branch: { id: number; name: string };
  updatedAt: string;
}

export interface InventoryStockListResponse {
  items: InventoryStock[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

export interface InventoryMovement {
  id: number;
  productId: number;
  branchId: number;
  type: string;
  quantity: number;
  reference: string | null;
  userId: number;
  occurredAt: string;
  product: { id: number; sku: string; name: string };
  branch: { id: number; name: string };
  user: { id: number; name: string };
}

export interface InventoryAdjustmentResponse {
  inventory: InventoryStock;
  movement: InventoryMovement;
}

export interface SaleItem {
  id: number;
  productId: number;
  quantity: number;
  unitPrice: number;
  unitCost: number;
  product: { id: number; sku: string; name: string };
}

export interface Sale {
  id: number;
  branchId: number;
  customerId: number | null;
  userId: number;
  occurredAt: string;
  total: number;
  branch: { id: number; name: string };
  customer: { id: number; name: string } | null;
  user: { id: number; name: string };
  items: SaleItem[];
}

export interface SaleListResponse {
  items: Sale[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

export interface CartItem {
  productId: number;
  sku: string;
  name: string;
  unitPrice: number;
  quantity: number;
}
