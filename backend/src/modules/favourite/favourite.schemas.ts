import { z } from 'zod';

export const addFavouriteSchema = z
  .object({
    propertyId: z.string().uuid('Property ID must be a valid UUID'),
  })
  .strict();

export const favouriteParamSchema = z
  .object({
    propertyId: z.string().uuid('Property ID must be a valid UUID'),
  })
  .strict();

export const favouriteQuerySchema = z
  .object({
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(50).default(20),
  })
  .strict();
