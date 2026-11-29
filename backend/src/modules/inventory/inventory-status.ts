export type InventoryStatus = 'normal' | 'bajo' | 'agotado';

export function getInventoryStatus(
  quantity: number,
  minStock: number,
): InventoryStatus {
  if (quantity === 0) return 'agotado';
  if (quantity <= minStock) return 'bajo';
  return 'normal';
}
