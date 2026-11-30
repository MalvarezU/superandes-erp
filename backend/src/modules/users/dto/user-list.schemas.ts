import { z } from 'zod';
import { UserRole } from '../../../generated/prisma/enums';

const positiveId = z.coerce.number().int().positive();

export const userListQuerySchema = z.strictObject({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
  q: z
    .string()
    .trim()
    .max(180)
    .optional()
    .transform((value) => value || undefined),
  role: z.enum(UserRole).optional(),
  branchId: positiveId.optional(),
  isActive: z
    .enum(['true', 'false'])
    .optional()
    .transform((value) => (value === undefined ? undefined : value === 'true')),
});

export type UserListQuery = z.infer<typeof userListQuerySchema>;
