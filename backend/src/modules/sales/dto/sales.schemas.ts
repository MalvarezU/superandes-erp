import { z } from 'zod';

const positiveId = z.coerce.number().int().positive();
const dateTime = z.string().datetime({ offset: true });
const pagination = {
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
};

export const saleListQuerySchema = z
  .strictObject({
    branchId: positiveId.optional(),
    customerId: positiveId.optional(),
    userId: positiveId.optional(),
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

export const createSaleSchema = z.object({
  branchId: positiveId,
  customerId: positiveId.optional(),
  occurredAt: dateTime.optional(),
  total: z.number().nonnegative().optional(),
  paymentMethod: z.enum(['EFECTIVO', 'TARJETA']).default('EFECTIVO'),
  items: z
    .array(
      z.strictObject({
        productId: positiveId,
        quantity: z.coerce.number().int().positive().max(2_147_483_647),
      }),
    )
    .min(1)
    .max(100),
});

export type SaleListQuery = z.infer<typeof saleListQuerySchema>;
export type CreateSaleInput = z.infer<typeof createSaleSchema>;
