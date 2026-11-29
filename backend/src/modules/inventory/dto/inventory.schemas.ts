import { z } from 'zod';

const positiveId = z.coerce.number().int().positive();
const pagination = {
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
};

export const stockQuerySchema = z.strictObject({
  branchId: positiveId.optional(),
  categoryId: positiveId.optional(),
  status: z.enum(['normal', 'bajo', 'agotado']).optional(),
  ...pagination,
});

export const criticalQuerySchema = z.strictObject({
  branchId: positiveId.optional(),
  categoryId: positiveId.optional(),
});

export const movementsQuerySchema = z.strictObject({
  branchId: positiveId.optional(),
  productId: positiveId.optional(),
  ...pagination,
});

export const inventoryAdjustmentSchema = z.strictObject({
  productId: positiveId,
  branchId: positiveId,
  delta: z.coerce
    .number()
    .int()
    .min(-2_147_483_647)
    .max(2_147_483_647)
    .refine((value) => value !== 0, 'El ajuste no puede ser cero'),
  reason: z.string().trim().min(10).max(180),
});

export type StockQuery = z.infer<typeof stockQuerySchema>;
export type CriticalQuery = z.infer<typeof criticalQuerySchema>;
export type MovementsQuery = z.infer<typeof movementsQuerySchema>;
export type InventoryAdjustmentInput = z.infer<
  typeof inventoryAdjustmentSchema
>;
