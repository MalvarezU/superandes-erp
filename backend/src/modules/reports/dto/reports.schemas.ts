import { z } from 'zod';

const positiveId = z.coerce.number().int().positive();
const dateTime = z.string().datetime({ offset: true });

export const criticalInventoryReportQuerySchema = z.strictObject({
  branchId: positiveId.optional(),
  categoryId: positiveId.optional(),
});

export const salesReportQuerySchema = z
  .strictObject({
    branchId: positiveId.optional(),
    categoryId: positiveId.optional(),
    customerId: positiveId.optional(),
    userId: positiveId.optional(),
    dateFrom: dateTime.optional(),
    dateTo: dateTime.optional(),
  })
  .superRefine((query, context) => {
    if (
      query.dateFrom &&
      query.dateTo &&
      new Date(query.dateFrom).getTime() > new Date(query.dateTo).getTime()
    ) {
      context.addIssue({
        code: 'custom',
        path: ['dateTo'],
        message: 'dateTo must be greater than or equal to dateFrom',
      });
    }
  });

export type CriticalInventoryReportQuery = z.infer<
  typeof criticalInventoryReportQuerySchema
>;
export type SalesReportQuery = z.infer<typeof salesReportQuerySchema>;

export const reportsOverviewQuerySchema = salesReportQuerySchema;

export type ReportsOverviewQuery = z.infer<typeof reportsOverviewQuerySchema>;
