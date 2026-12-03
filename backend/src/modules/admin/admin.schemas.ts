import { z } from 'zod';

export const adminUserQuerySchema = z.object({
  page: z.coerce.number().int().positive().default(1),
  limit: z.coerce.number().int().positive().max(100).default(20),
  search: z.string().trim().min(1).optional(),
  role: z.enum(['TENANT', 'LANDLORD', 'AGENT', 'ADMIN']).optional(),
  isSuspended: z
    .preprocess((val) => {
      if (val === 'true' || val === true) return true;
      if (val === 'false' || val === false) return false;
      return val;
    }, z.boolean().optional()),
  sortBy: z.enum(['createdAt', 'name', 'email', 'role']).default('createdAt'),
  sortOrder: z.enum(['asc', 'desc']).default('desc'),
});

export const userIdParamSchema = z.object({
  id: z.string().uuid({ message: 'User ID must be a valid UUID' }),
});

export const suspendUserSchema = z.object({
  reason: z.string().trim().min(3).max(500).optional(),
});

export type AdminUserQueryParams = z.infer<typeof adminUserQuerySchema>;
export type UserIdParam = z.infer<typeof userIdParamSchema>;
export type SuspendUserInput = z.infer<typeof suspendUserSchema>;
