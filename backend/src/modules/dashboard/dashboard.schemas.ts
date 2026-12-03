import { z } from 'zod';

export const dashboardQuerySchema = z
  .object({
    recentLimit: z.coerce.number().int().min(1).max(50).default(10),
  })
  .strict();
