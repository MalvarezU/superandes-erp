import { z } from 'zod';

const supplierFields = {
  name: z.string().trim().min(2).max(160),
  contact: z.string().trim().min(3).max(180),
  leadTimeDays: z.coerce.number().int().positive().max(2_147_483_647),
};

export const createSupplierSchema = z.strictObject(supplierFields);
export const updateSupplierSchema = z.strictObject(supplierFields);

export type CreateSupplierInput = z.infer<typeof createSupplierSchema>;
export type UpdateSupplierInput = z.infer<typeof updateSupplierSchema>;
