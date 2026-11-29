import { z } from 'zod';

const positiveId = z.coerce.number().int().positive();
const money = z
  .number()
  .finite()
  .nonnegative()
  .max(9_999_999_999.99)
  .refine(
    (value) => Math.abs(value * 100 - Math.round(value * 100)) < 1e-7,
    'El valor debe tener como máximo dos decimales',
  );

const productFields = {
  sku: z
    .string()
    .trim()
    .min(1)
    .max(60)
    .regex(/^[A-Za-z0-9][A-Za-z0-9._-]*$/, 'El SKU tiene un formato inválido')
    .transform((value) => value.toUpperCase()),
  name: z.string().trim().min(2).max(180),
  categoryId: positiveId,
  salePrice: money,
  cost: money,
  minStock: z.coerce.number().int().nonnegative().max(2_147_483_647),
};

export const createProductSchema = z.strictObject(productFields);
export const updateProductSchema = z.strictObject(productFields);

export const productListQuerySchema = z.strictObject({
  q: z
    .string()
    .trim()
    .max(180)
    .optional()
    .transform((value) => value || undefined),
  categoryId: positiveId.optional(),
  active: z
    .enum(['true', 'false'])
    .optional()
    .transform((value) => (value === undefined ? undefined : value === 'true')),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
});

export type CreateProductInput = z.infer<typeof createProductSchema>;
export type UpdateProductInput = z.infer<typeof updateProductSchema>;
export type ProductListQuery = z.infer<typeof productListQuerySchema>;
