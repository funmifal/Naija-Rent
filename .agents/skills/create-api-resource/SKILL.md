---
name: create-api-resource
description: Repeatable workflow for implementing a complete, secure REST API resource in Express with Zod validation, Prisma queries, ownership checks, and integration tests.
---

# Create API Resource Workflow

## 1. When the Skill Should Be Used

Use this skill whenever you need to build a new backend REST API resource slice, such as:
- Property Management API (`/api/v1/properties`)
- Favourites API (`/api/v1/favourites`)
- Viewing Requests API (`/api/v1/viewing-requests`)
- Notifications API (`/api/v1/notifications`)
- Reports API (`/api/v1/reports`)
- User Profile API (`/api/v1/users`)

Do NOT use this skill for frontend-only components or database schema migrations alone.

---

## 2. What Information Must Be Checked First

Before creating the API resource:
1. **PRD Requirements:** Identify the functional requirements (FR-01 to FR-15) and acceptance criteria in `PRD.md` corresponding to the resource.
2. **API Standards:** Read `.agents/rules/api-standard.md` for endpoint paths, HTTP verbs, status codes, and standard response envelopes (`{ success, data, meta }`).
3. **Security Standards:** Read `.agents/rules/security.md` to identify role requirements (`TENANT`, `LANDLORD`, `AGENT`, `ADMIN`) and ownership boundaries.
4. **Database Models:** Verify that the required Prisma models exist in `backend/prisma/schema.prisma`. If not, run the `prisma-schema-change` skill first.

---

## 3. Preconditions

- Underlying database models and migrations have been applied.
- Base Express application and middleware (`authenticateToken`, `requireRole`, `validateRequest`, centralized error handler) are operational.
- Git working directory is clean.

---

## 4. Step-by-Step Workflow

### Step 1: Create Module Directory
Create a dedicated module folder under `backend/src/modules/<resource-name>/`:
```text
backend/src/modules/<resource-name>/
├── <resource-name>.schema.ts
├── <resource-name>.types.ts
├── <resource-name>.service.ts
├── <resource-name>.controller.ts
└── <resource-name>.routes.ts
```

### Step 2: Define Zod Validation Schemas
In `<resource-name>.schema.ts`, define strict schemas for incoming requests:
- Params schema (validating UUID/CUID in route parameters).
- Body schemas for `create` and `update` (using `.strict()` or ensuring unknown fields are stripped).
- Query schema for filtering, pagination (`page`, `limit`), and sorting (`sortBy`, `sortOrder`).
- Export inferred TypeScript types using `z.infer`:
  ```ts
  export const createPropertySchema = z.object({
    title: z.string().min(5).max(120),
    description: z.string().min(20).max(5000),
    propertyType: z.nativeEnum(PropertyType),
    rentalPeriod: z.nativeEnum(RentalPeriod).default(RentalPeriod.YEARLY),
    price: z.number().positive(),
    bedrooms: z.number().int().min(0).max(50),
    bathrooms: z.number().int().min(1).max(50),
    address: z.string().min(5),
    city: z.string().min(2),
    area: z.string().min(2),
    state: z.string().min(2),
    latitude: z.number().optional(),
    longitude: z.number().optional(),
  });

  export type CreatePropertyInput = z.infer<typeof createPropertySchema>;
  ```

### Step 3: Implement the Service Layer
In `<resource-name>.service.ts`, implement business logic and data access:
- Inject user identity from `req.user.id` passed by the controller.
- **Never trust client-supplied owner IDs.** Always use the authenticated user ID.
- Check resource existence before mutation; throw `NotFoundError` if missing.
- Enforce ownership: verify `resource.ownerId === userId` (or `userRole === 'ADMIN'`); throw `ForbiddenError` if unauthorized.
- Execute Prisma queries with explicit `select` or `include` to omit sensitive fields (e.g. `passwordHash`).
- For list queries: implement offset/limit pagination, calculate `total`, `totalPages`, `hasNextPage`, and return `{ data, meta }`.

### Step 4: Implement the Controller
In `<resource-name>.controller.ts`:
- Extract validated data from `req.body`, `req.params`, and `req.query`.
- Extract authenticated user context from `req.user!`.
- Call the corresponding service method.
- Return the standardized JSON envelope:
  - Single item: `res.status(200|201).json({ success: true, data })`
  - Paginated list: `res.status(200).json({ success: true, data, meta })`
  - Deletion: `res.status(204).send()` or `res.status(200).json({ success: true, data: null })`

### Step 5: Wire the Routes
In `<resource-name>.routes.ts`:
- Instantiate `express.Router()`.
- Attach `authenticateToken` middleware for protected endpoints.
- Attach `requireRole(...)` middleware if restricted to specific roles (e.g., `LANDLORD`, `AGENT`).
- Attach `validateRequest({ body, query, params })` middleware.
- Register endpoints following REST conventions:
  - `GET /` -> `list`
  - `POST /` -> `create`
  - `GET /:id` -> `getById`
  - `PATCH /:id` -> `update`
  - `DELETE /:id` -> `delete`

### Step 6: Mount Router in Main App
- In `backend/src/app.ts`, mount the router at `/api/v1/<resource-name>`.

### Step 7: Write Integration Tests
In `backend/tests/integration/<resource-name>.test.ts`:
- Test successful operations (200 / 201).
- Test validation failures (422) with missing or malformed inputs.
- Test authentication requirements (401) with missing or expired token.
- Test authorization boundaries (403) when user lacks role or attempts to mutate another user's resource.
- Test not found behavior (404) with non-existent IDs.

---

## 5. Files or Systems Likely to Be Affected

- `backend/src/modules/<resource-name>/*`
- `backend/src/app.ts` (route registration)
- `backend/tests/integration/<resource-name>.test.ts`
- Documentation (API specs / `README.md`)

---

## 6. Validation Requirements

- Input is fully validated via Zod; unknown parameters are rejected or stripped.
- All responses match the standard JSON envelope `{ success, data, meta? }`.
- Status codes strictly adhere to `.agents/rules/api-standard.md`.
- No sensitive fields (`passwordHash`, internal stack traces) leaked in responses.
- `npx tsc --noEmit` passes with zero errors.

---

## 7. Testing Requirements

- **Happy Path:** Create, read, update, list, and delete operations return correct data and status codes.
- **Validation:** Missing required fields, negative prices, or malformed UUIDs return 422 with detailed field errors.
- **Authentication:** Unauthenticated requests return 401.
- **Authorization & IDOR:** User A attempting to modify User B's resource returns 403 Forbidden.
- **Pagination:** List endpoint respects `page` and `limit`, returning accurate `meta` counters.

---

## 8. Completion Criteria

- [ ] All resource endpoints implemented and mounted under `/api/v1/<resource>`.
- [ ] Zod validation schemas strictly enforce input types.
- [ ] Service enforces resource ownership and business rules.
- [ ] Integration tests pass with 100% success rate.
- [ ] Code follows `.agents/rules/coding-standard.md` and passes linter/typechecker.

---

## 9. Common Mistakes to Avoid

- **Trusting Client IDs:** Reading `ownerId` or `userId` from `req.body` instead of `req.user.id`.
- **Fat Controllers:** Putting database queries or business validation inside the controller instead of the service.
- **Inconsistent Envelope:** Returning raw arrays `[...]` or unformatted objects `{ id, ... }` instead of `{ success: true, data: ... }`.
- **Missing Pagination Caps:** Allowing clients to request `limit=100000`, causing denial of service. Always enforce `max(50)`.
- **Leaking Passwords:** Forgetting to exclude `passwordHash` when returning user/owner relations.
