import type { InventoryMovementType } from '../../../generated/prisma/enums';
import type { InventoryStatus } from '../inventory-status';

export interface InventoryStockResponseDto {
  id: number;
  productId: number;
  branchId: number;
  quantity: number;
  status: InventoryStatus;
  minStock: number;
  product: {
    id: number;
    sku: string;
    name: string;
    salePrice: number;
    cost: number;
    isActive: boolean;
  };
  category: {
    id: number;
    name: string;
  };
  branch: {
    id: number;
    name: string;
  };
  updatedAt: Date;
}

export interface InventoryStockListResponseDto {
  items: InventoryStockResponseDto[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

export interface InventoryMovementResponseDto {
  id: number;
  productId: number;
  branchId: number;
  type: InventoryMovementType;
  quantity: number;
  reference: string | null;
  userId: number;
  occurredAt: Date;
  product: {
    id: number;
    sku: string;
    name: string;
  };
  branch: {
    id: number;
    name: string;
  };
  user: {
    id: number;
    name: string;
  };
}

export interface InventoryMovementListResponseDto {
  items: InventoryMovementResponseDto[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

export interface InventoryAdjustmentResponseDto {
  inventory: InventoryStockResponseDto;
  movement: InventoryMovementResponseDto;
}
