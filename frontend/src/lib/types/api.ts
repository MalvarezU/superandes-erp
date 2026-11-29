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

export interface Supplier {
  id: number;
  name: string;
  contact: string;
  leadTimeDays: number;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface SupplierFormValues {
  name: string;
  contact: string;
  leadTimeDays: number;
}

export type PurchaseOrderStatus = 'PENDING' | 'SENT' | 'RECEIVED' | 'CANCELLED';

export interface PurchaseOrderItem {
  id: number;
  productId: number;
  quantity: number;
  unitCost: number;
  product: { id: number; sku: string; name: string };
}

export interface PurchaseOrder {
  id: number;
  supplierId: number;
  branchId: number;
  status: PurchaseOrderStatus;
  createdAt: string;
  expectedDate: string;
  receivedDate: string | null;
  total: number;
  isLate: boolean;
  supplier: { id: number; name: string };
  branch: { id: number; name: string };
  items: PurchaseOrderItem[];
}

export interface PurchaseOrderListResponse {
  items: PurchaseOrder[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

export interface PurchaseOrderFilters {
  branchId?: number;
  supplierId?: number;
  status?: PurchaseOrderStatus;
  from?: string;
  to?: string;
  page?: number;
  pageSize?: number;
}

export interface KpiResult {
  name: string;
  code: string;
  id: string;
  key: string;
  label: string;
  title: string;
  value: number;
  formula: string;
  period: { from: string | null; to: string | null };
  filters: Record<string, unknown>;
  generatedAt: string;
  sinDatos: boolean;
}

export interface KpiSeriesPoint {
  period: string;
  value: number;
}

export interface KpiSeriesResponse {
  metric: string;
  normalizedMetric: string;
  granularity: string;
  points: KpiSeriesPoint[];
  data: KpiSeriesPoint[];
  series: KpiSeriesPoint[];
  items: KpiSeriesPoint[];
  filters: Record<string, unknown>;
  generatedAt: string;
}

export interface ChatResult {
  response: string;
  degraded: boolean;
  toolsInvoked: string[];
  status: 'COMPLETED' | 'FAILED' | 'INSUFFICIENT_DATA';
  model: string | null;
  totalTokens: number;
  latencyMs: number;
}

export interface AgentRun {
  id: number;
  agentType: string;
  userId: number;
  parameters: Record<string, unknown> | null;
  dataUsed: Record<string, unknown> | null;
  output: Record<string, unknown> | null;
  approved: boolean;
  status: string;
  promptVersion: string | null;
  model: string | null;
  createdAt: string;
}

export interface ConsolidatedResult {
  runId: number | null;
  degraded: boolean;
  inventory: unknown;
  commercial: unknown;
  recommendation: {
    status: 'PENDING' | 'NONE';
    draft?: Record<string, unknown>;
  };
  model: string;
}

export interface AuditLogEntry {
  id: number;
  userId: number;
  action: string;
  entityType: string;
  entityId: number | null;
  detail: unknown;
  createdAt: string;
  user: { id: number; name: string; email: string; role: string };
}

export interface AuditLogListResponse {
  items: AuditLogEntry[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

export interface QueryAuditLog {
  page?: number;
  pageSize?: number;
  userId?: number;
  action?: string;
  entityType?: string;
  from?: string;
  to?: string;
}

export interface QueryAgentRuns {
  limit?: number;
}

export interface AuditLogEntry {
  id: number;
  userId: number;
  action: string;
  entityType: string;
  entityId: number | null;
  detail: unknown;
  createdAt: string;
  user: { id: number; name: string; email: string; role: string };
}

export interface AuditLogListResponse {
  items: AuditLogEntry[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

export interface QueryAuditLog {
  page?: number;
  pageSize?: number;
  userId?: number;
  action?: string;
  entityType?: string;
  from?: string;
  to?: string;
}

export interface QueryAgentRuns {
  limit?: number;
}
