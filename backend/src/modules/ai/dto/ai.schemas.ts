import { z } from 'zod';

export const chatSchema = z.strictObject({
  question: z.string().trim().min(1).max(500),
});

export const inventoryRunSchema = z.strictObject({
  branchId: z.coerce.number().int().positive().optional(),
  categoryId: z.coerce.number().int().positive().optional(),
});

export const commercialRunSchema = z.strictObject({
  branchId: z.coerce.number().int().positive().optional(),
  periodo: z.string().trim().min(1).max(40).optional(),
});

export const consolidatedRunSchema = z.strictObject({
  branchId: z.coerce.number().int().positive().optional(),
  categoryId: z.coerce.number().int().positive().optional(),
  periodo: z.string().trim().min(1).max(40).optional(),
});

export type ChatInput = z.infer<typeof chatSchema>;
export type InventoryRunInput = z.infer<typeof inventoryRunSchema>;
export type CommercialRunInput = z.infer<typeof commercialRunSchema>;
export type ConsolidatedRunInput = z.infer<typeof consolidatedRunSchema>;
