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

const coordinatePairsRefine = <T extends {
  approxLatitude?: number | null;
  approxLongitude?: number | null;
  exactLatitude?: number | null;
  exactLongitude?: number | null;
}>(
  schema: z.ZodType<T>
) =>
  schema
    .refine(
      (d) =>
        (d.approxLatitude != null && d.approxLongitude != null) ||
        (d.approxLatitude == null && d.approxLongitude == null),
      {
        message:
          'approxLatitude and approxLongitude must both be provided or both be null/omitted.',
        path: ['approxLatitude'],
      }
    )
    .refine(
      (d) =>
        (d.exactLatitude != null && d.exactLongitude != null) ||
        (d.exactLatitude == null && d.exactLongitude == null),
      {
        message:
          'exactLatitude and exactLongitude must both be provided or both be null/omitted.',
        path: ['exactLatitude'],
      }
    );

export const createPropertySchema = coordinatePairsRefine(
  z.object({
    title: z.string().min(10, 'Title must be at least 10 characters').max(120),
    description: z
      .string()
      .min(20, 'Description must be at least 20 characters')
      .max(5000),
    propertyType: propertyTypeEnum,
    rentalPeriod: rentalPeriodEnum.default('YEARLY'),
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
    toilets: z.number().int().min(1).max(50).default(1),
    isFurnished: z.boolean().default(false),
    isServiced: z.boolean().default(false),
    amenityIds: z
      .array(z.string().uuid('Amenity ID must be a valid UUID'))
      .max(30)
      .optional()
      .default([]),
    images: z
      .array(
        z.object({
          imageUrl: z.string().url('Image URL must be a valid URL'),
          displayOrder: z.number().int().min(0).default(0),
          isCover: z.boolean().default(false),
        })
      )
      .max(25)
      .optional()
      .default([])
      .refine(
        (imgs) => imgs.filter((img) => img.isCover).length <= 1,
        { message: 'At most one image may be designated as the cover photo.' }
      ),
  })
);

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

/**
 * Strict Staged Listing Edit Payload (Section 7.3)
 */
export const pendingListingEditPayloadSchema = z
  .object({
    schemaVersion: z.literal(1),
    submissionId: z.string().uuid(),
    submittedAt: z.string().datetime(),
    data: z
      .object({
        title: z.string().min(10).max(120),
        description: z.string().min(20).max(5000),
        propertyType: propertyTypeEnum,
        rentalPeriod: rentalPeriodEnum,
        price: z.number().int().positive(),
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
          .min(1, 'At least 1 image is required for published listing')
          .max(25)
          .refine(
            (imgs) => imgs.filter((img) => img.isCover).length === 1,
            { message: 'Exactly one image must be designated as cover photo.' }
          ),
        amenityIds: z
          .array(z.string().uuid())
          .max(30)
          .refine(
            (ids) => new Set(ids).size === ids.length,
            { message: 'Duplicate amenity IDs are not permitted.' }
          ),
      })
      .strict()
      .refine(
        (d) =>
          (d.approxLatitude != null && d.approxLongitude != null) ||
          (d.approxLatitude == null && d.approxLongitude == null),
        {
          message:
            'approxLatitude and approxLongitude must both be provided or both be null/omitted.',
        }
      )
      .refine(
        (d) =>
          (d.exactLatitude != null && d.exactLongitude != null) ||
          (d.exactLatitude == null && d.exactLongitude == null),
        {
          message:
            'exactLatitude and exactLongitude must both be provided or both be null/omitted.',
        }
      ),
  })
  .strict();

export const submitPendingEditsSchema = z
  .object({
    title: z.string().min(10).max(120),
    description: z.string().min(20).max(5000),
    propertyType: propertyTypeEnum,
    rentalPeriod: rentalPeriodEnum,
    price: z.number().int().positive(),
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
      .min(1)
      .max(25)
      .refine(
        (imgs) => imgs.filter((img) => img.isCover).length === 1,
        { message: 'Exactly one image must be designated as cover photo.' }
      ),
    amenityIds: z
      .array(z.string().uuid())
      .max(30)
      .refine(
        (ids) => new Set(ids).size === ids.length,
        { message: 'Duplicate amenity IDs are not permitted.' }
      ),
  })
  .strict()
  .refine(
    (d) =>
      (d.approxLatitude != null && d.approxLongitude != null) ||
      (d.approxLatitude == null && d.approxLongitude == null),
    {
      message:
        'approxLatitude and approxLongitude must both be provided or both be null/omitted.',
    }
  )
  .refine(
    (d) =>
      (d.exactLatitude != null && d.exactLongitude != null) ||
      (d.exactLatitude == null && d.exactLongitude == null),
    {
      message:
        'exactLatitude and exactLongitude must both be provided or both be null/omitted.',
    }
  );

export const moderateListingSchema = z
  .object({
    decision: z.enum(['APPROVE', 'REJECT']),
    rejectionReason: z.string().min(5).optional(),
  })
  .refine(
    (data) => data.decision !== 'REJECT' || (data.rejectionReason && data.rejectionReason.trim().length >= 5),
    {
      message: 'A rejection reason of at least 5 characters is required when rejecting a listing.',
      path: ['rejectionReason'],
    }
  );

export const moderatePendingEditsSchema = z
  .object({
    decision: z.enum(['APPROVE', 'REJECT']),
    expectedSubmissionId: z.string().uuid('expectedSubmissionId must be a valid UUID'),
    rejectionReason: z.string().min(5).optional(),
  })
  .refine(
    (data) => data.decision !== 'REJECT' || (data.rejectionReason && data.rejectionReason.trim().length >= 5),
    {
      message: 'A rejection reason of at least 5 characters is required when rejecting proposed edits.',
      path: ['rejectionReason'],
    }
  );

export const withdrawPendingEditsSchema = z.object({
  expectedSubmissionId: z.string().uuid('expectedSubmissionId must be a valid UUID'),
});

export const updateStatusSchema = z.object({
  status: propertyStatusEnum,
});

export const addImageSchema = z.object({
  displayOrder: z.coerce.number().int().min(0).default(0).optional(),
  isCover: z
    .preprocess((val) => {
      if (typeof val === 'string') return val === 'true';
      return val;
    }, z.boolean().default(false))
    .optional(),
});

export const propertyQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(20),
  q: z.string().optional(),
  search: z.string().optional(),
  location: z.string().optional(),
  city: z.string().optional(),
  neighborhood: z.string().optional(),
  state: z.string().optional(),
  propertyType: propertyTypeEnum.optional(),
  rentalPeriod: rentalPeriodEnum.optional(),
  minPrice: z.coerce.number().int().min(0).optional(),
  maxPrice: z.coerce.number().int().min(0).optional(),
  bedrooms: z.coerce.number().int().min(0).optional(),
  bathrooms: z.coerce.number().int().min(0).optional(),
  status: propertyStatusEnum.optional(),
  isFurnished: z
    .preprocess((val) => {
      if (val === 'true') return true;
      if (val === 'false') return false;
      return val;
    }, z.boolean().optional()),
  isServiced: z
    .preprocess((val) => {
      if (val === 'true') return true;
      if (val === 'false') return false;
      return val;
    }, z.boolean().optional()),
  amenities: z.string().optional(),
  amenityIds: z.string().optional(),
  sortBy: z.enum(['createdAt', 'price', 'bedrooms']).default('createdAt'),
  sortOrder: z.enum(['asc', 'desc']).default('desc'),
});

export const propertyIdParamSchema = z.object({
  id: z.string().uuid('Property ID must be a valid UUID'),
});

export const propertyImageParamsSchema = z.object({
  id: z.string().uuid('Property ID must be a valid UUID'),
  imageId: z.string().uuid('Image ID must be a valid UUID'),
});

export const contactHostSchema = z
  .object({
    message: z.string().min(5, 'Message must be at least 5 characters').max(1000),
    phone: z.string().optional(),
  })
  .strict();
