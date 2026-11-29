import { z } from 'zod';
import type { PurchaseOrderStatus } from '../../../generated/prisma/enums';

const positiveId = z.coerce.number().int().positive();
const dateTime = z.string().datetime({ offset: true });
const pagination = {
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
};

export const purchaseOrderListQuerySchema = z
  .strictObject({
    branchId: positiveId.optional(),
    supplierId: positiveId.optional(),
    status: z.enum(['PENDING', 'SENT', 'RECEIVED', 'CANCELLED']).optional(),
    from: dateTime.optional(),
    to: dateTime.optional(),
    ...pagination,
  })
  .superRefine((query, context) => {
    if (
      query.from &&
      query.to &&
      new Date(query.from).getTime() > new Date(query.to).getTime()
    ) {
      context.addIssue({
        code: 'custom',
        path: ['to'],
        message: 'The end date must be greater than or equal to the start date',
      });
    }
  });

export const createPurchaseOrderSchema = z.object({
  supplierId: positiveId,
  branchId: positiveId,
  expectedDate: dateTime,
  total: z.number().nonnegative().optional(),
  items: z
    .array(
      z.strictObject({
        productId: positiveId,
        quantity: z.coerce.number().int().positive().max(2_147_483_647),
        unitCost: z.coerce.number().nonnegative().max(9_999_999_999.99),
      }),
    )
    .min(1)
    .max(100),
});

export const updatePurchaseOrderStatusSchema = z.strictObject({
  status: z.enum([
    'PENDING',
    'SENT',
    'RECEIVED',
    'CANCELLED',
  ]) satisfies z.ZodType<PurchaseOrderStatus>,
});

export type PurchaseOrderListQuery = z.infer<
  typeof purchaseOrderListQuerySchema
>;
export type CreatePurchaseOrderInput = z.infer<
  typeof createPurchaseOrderSchema
>;
export type UpdatePurchaseOrderStatusInput = z.infer<
  typeof updatePurchaseOrderStatusSchema
>;
