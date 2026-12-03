import { z } from 'zod';

export const propertyTypeEnum = z.enum([
  'APARTMENT',
  'HOUSE',
  'DUPLEX',
  'TERRACE',
  'STUDIO',
  'PENTHOUSE',
  'COMMERCIAL',
]);

export const rentalPeriodEnum = z.enum(['YEARLY', 'MONTHLY']);

export const propertyStatusEnum = z.enum([
  'DRAFT',
  'PENDING_REVIEW',
  'PUBLISHED',
  'UNAVAILABLE',
  'RENTED',
  'REJECTED',
  'ARCHIVED',
]);

/**
 * Coordinate pair refinement:
 * Both coordinates must be provided or both omitted/null.
 */
const coordinatePairsRefine = <
  T extends {
    approxLatitude?: number | null;
    approxLongitude?: number | null;
    exactLatitude?: number | null;
    exactLongitude?: number | null;
  }
>(
  schema: z.ZodType<T>
) =>
  schema
    .refine(
      (d) =>
        (d.approxLatitude != null && d.approxLongitude != null) ||
        (d.approxLatitude == null && d.approxLongitude == null),
      {
        message: 'Approximate latitude and longitude must both be provided or both omitted.',
        path: ['approxLatitude'],
      }
    )
    .refine(
      (d) =>
        (d.exactLatitude != null && d.exactLongitude != null) ||
        (d.exactLatitude == null && d.exactLongitude == null),
      {
        message: 'Exact latitude and longitude must both be provided or both omitted.',
        path: ['exactLatitude'],
      }
    );

/**
 * Create Property Schema
 * Aligns strictly with backend createPropertySchema
 */
export const createPropertySchema = coordinatePairsRefine(
  z.object({
    title: z.string().min(10, 'Title must be at least 10 characters').max(120, 'Title cannot exceed 120 characters'),
    description: z
      .string()
      .min(20, 'Description must be at least 20 characters')
      .max(5000, 'Description cannot exceed 5000 characters'),
    propertyType: propertyTypeEnum,
    rentalPeriod: rentalPeriodEnum.default('YEARLY'),
    price: z.number().int().positive('Price must be a positive integer in NGN'),
    displayAddress: z.string().min(5, 'Display address must be at least 5 characters').max(200),
    exactAddress: z.string().min(5, 'Exact street address must be at least 5 characters').max(300),
    neighborhood: z.string().min(2, 'Neighborhood must be at least 2 characters').max(100),
    city: z.string().min(2, 'City must be at least 2 characters').max(100),
    state: z.string().min(2, 'State must be at least 2 characters').max(100),
    approxLatitude: z.number().min(-90).max(90).nullable().optional(),
    approxLongitude: z.number().min(-180).max(180).nullable().optional(),
    exactLatitude: z.number().min(-90).max(90).nullable().optional(),
    exactLongitude: z.number().min(-180).max(180).nullable().optional(),
    bedrooms: z.number().int().min(0, 'Bedrooms cannot be negative').max(50),
    bathrooms: z.number().int().min(1, 'At least 1 bathroom required').max(50),
    toilets: z.number().int().min(1, 'At least 1 toilet required').max(50).default(1),
    isFurnished: z.boolean().default(false),
    isServiced: z.boolean().default(false),
    amenityIds: z
      .array(z.string().uuid('Amenity ID must be a valid UUID'))
      .max(30, 'Cannot select more than 30 amenities')
      .optional()
      .default([]),
  })
);

export type CreatePropertyFormData = z.infer<typeof createPropertySchema>;

/**
 * Update Draft Property Schema
 * Aligns strictly with backend updateDraftPropertySchema
 */
export const updateDraftPropertySchema = coordinatePairsRefine(
  z.object({
    title: z.string().min(10).max(120).optional(),
    description: z.string().min(20).max(5000).optional(),
    propertyType: propertyTypeEnum.optional(),
    rentalPeriod: rentalPeriodEnum.optional(),
    price: z.number().int().positive().optional(),
    displayAddress: z.string().min(5).max(200).optional(),
    exactAddress: z.string().min(5).max(300).optional(),
    neighborhood: z.string().min(2).max(100).optional(),
    city: z.string().min(2).max(100).optional(),
    state: z.string().min(2).max(100).optional(),
    approxLatitude: z.number().min(-90).max(90).nullable().optional(),
    approxLongitude: z.number().min(-180).max(180).nullable().optional(),
    exactLatitude: z.number().min(-90).max(90).nullable().optional(),
    exactLongitude: z.number().min(-180).max(180).nullable().optional(),
    bedrooms: z.number().int().min(0).max(50).optional(),
    bathrooms: z.number().int().min(1).max(50).optional(),
    toilets: z.number().int().min(1).max(50).optional(),
    isFurnished: z.boolean().optional(),
    isServiced: z.boolean().optional(),
    amenityIds: z
      .array(z.string().uuid('Amenity ID must be a valid UUID'))
      .max(30)
      .optional(),
  })
);

export type UpdateDraftPropertyFormData = z.infer<typeof updateDraftPropertySchema>;

/**
 * Submit Staged Edits Schema (For Published Listings)
 * Aligns strictly with backend submitPendingEditsSchema
 */
export const submitPendingEditsSchema = z
  .object({
    title: z.string().min(10, 'Title must be at least 10 characters').max(120),
    description: z.string().min(20, 'Description must be at least 20 characters').max(5000),
    propertyType: propertyTypeEnum,
    rentalPeriod: rentalPeriodEnum,
    price: z.number().int().positive('Price must be a positive integer in NGN'),
    displayAddress: z.string().min(5).max(200),
    exactAddress: z.string().min(5).max(300),
    neighborhood: z.string().min(2).max(100),
    city: z.string().min(2).max(100),
    state: z.string().min(2).max(100),
    approxLatitude: z.number().min(-90).max(90).nullable().optional(),
    approxLongitude: z.number().min(-180).max(180).nullable().optional(),
    exactLatitude: z.number().min(-90).max(90).nullable().optional(),
    exactLongitude: z.number().min(-180).max(180).nullable().optional(),
    bedrooms: z.number().int().min(0).max(50),
    bathrooms: z.number().int().min(1).max(50),
    toilets: z.number().int().min(1).max(50),
    isFurnished: z.boolean(),
    isServiced: z.boolean(),
    images: z
      .array(
        z
          .object({
            imageUrl: z.string().url(),
            displayOrder: z.number().int().min(0),
            isCover: z.boolean(),
          })
          .strict()
      )
      .min(1, 'Published properties must have at least 1 photo')
      .max(25, 'Maximum 25 photos allowed')
      .refine((imgs) => imgs.filter((img) => img.isCover).length === 1, {
        message: 'Exactly one photo must be designated as cover photo.',
      }),
    amenityIds: z
      .array(z.string().uuid())
      .max(30)
      .refine((ids) => new Set(ids).size === ids.length, {
        message: 'Duplicate amenity IDs are not permitted.',
      }),
  })
  .strict();
