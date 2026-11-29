export interface ProductResponseDto {
  id: number;
  sku: string;
  name: string;
  categoryId: number;
  salePrice: number;
  cost: number;
  minStock: number;
  isActive: boolean;
  category: {
    id: number;
    name: string;
  };
  createdAt: Date;
  updatedAt: Date;
}

export interface ProductListResponseDto {
  items: ProductResponseDto[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}
