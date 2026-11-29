import type { PurchaseOrderStatus } from '../../../generated/prisma/enums';

export interface PurchaseOrderItemResponseDto {
  id: number;
  productId: number;
  quantity: number;
  unitCost: number;
  product: {
    id: number;
    sku: string;
    name: string;
  };
}

export interface PurchaseOrderResponseDto {
  id: number;
  supplierId: number;
  branchId: number;
  status: PurchaseOrderStatus;
  createdAt: Date;
  expectedDate: Date;
  receivedDate: Date | null;
  total: number;
  isLate: boolean;
  supplier: {
    id: number;
    name: string;
  };
  branch: {
    id: number;
    name: string;
  };
  items: PurchaseOrderItemResponseDto[];
}

export interface PurchaseOrderListResponseDto {
  items: PurchaseOrderResponseDto[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}
