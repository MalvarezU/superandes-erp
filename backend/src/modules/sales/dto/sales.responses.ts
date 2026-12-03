export interface SaleItemResponseDto {
  id: number;
  productId: number;
  quantity: number;
  unitPrice: number;
  unitCost: number;
  product: {
    id: number;
    sku: string;
    name: string;
  };
}

export interface SaleResponseDto {
  id: number;
  branchId: number;
  customerId: number | null;
  userId: number;
  occurredAt: Date;
  total: number;
  status: string;
  branch: {
    id: number;
    name: string;
  };
  customer: {
    id: number;
    name: string;
  } | null;
  user: {
    id: number;
    name: string;
  };
  items: SaleItemResponseDto[];
}

export interface SaleListResponseDto {
  items: SaleResponseDto[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}
