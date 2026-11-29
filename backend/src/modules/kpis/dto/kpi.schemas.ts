import { z } from 'zod';

const positiveId = z.coerce.number().int().positive();
const dateTime = z.string().datetime({ offset: true });

export const kpiQuerySchema = z
  .strictObject({
    dateFrom: dateTime.optional(),
    dateTo: dateTime.optional(),
    branchId: positiveId.optional(),
    categoryId: positiveId.optional(),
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

export const kpiSeriesQuerySchema = z
  .strictObject({
    metric: z.string().min(1),
    granularity: z.enum(['day', 'week', 'month']).default('day'),
    dateFrom: dateTime.optional(),
    dateTo: dateTime.optional(),
    branchId: positiveId.optional(),
    categoryId: positiveId.optional(),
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

export type KpiQuery = z.infer<typeof kpiQuerySchema>;
export type KpiSeriesQuery = z.infer<typeof kpiSeriesQuerySchema>;
