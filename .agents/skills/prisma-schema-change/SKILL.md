---
name: prisma-schema-change
description: Safe, repeatable workflow for adding, modifying, or migrating PostgreSQL database models, relationships, and indexes using Prisma ORM.
---

# Prisma Schema Change Workflow

## 1. When the Skill Should Be Used

Use this skill whenever you need to:
- Add a new database model to `schema.prisma` (e.g., User, Property, ViewingRequest, Favourite, etc.).
- Add or modify fields, relationships, enums, or foreign key constraints.
- Add database indexes to optimize query performance (e.g., search filters, foreign keys).
- Add unique constraints to enforce data integrity (e.g., unique email, unique favourite pair).
- Implement soft deletion or archiving fields on existing models.

Do NOT use this skill for inserting dummy seed data without schema alterations, or for writing application-level business queries.

---

## 2. What Information Must Be Checked First

Before modifying the database schema:
1. **PRD Data Model:** Check `PRD.md` Section 9 ("High-Level Data Model") and Section 10 ("Property Status") to ensure the proposed change matches requirements.
2. **Database Schema Rules:** Read `.agents/rules/database-schema.md` to verify naming conventions (`@@map`, `@map`), referential integrity (`Cascade` vs `Restrict`), and index patterns.
3. **Existing Schema:** Read `backend/prisma/schema.prisma` completely to understand existing models and relations.
4. **Migration History:** Check `backend/prisma/migrations/` to verify previous migrations and avoid conflicts.
5. **Impact on Application Code:** Check all backend services, controllers, Zod schemas, and TypeScript types that depend on the modified models.

---

## 3. Preconditions

- PostgreSQL instance is running and reachable via the connection string in `DATABASE_URL`.
- Git working tree has no uncommitted, broken changes.
- All existing migrations are applied (`npx prisma migrate status` indicates no drift or unapplied migrations).
- No hard drops of production columns without prior deprecation.

---

## 4. Step-by-Step Workflow

### Step 1: Design the Model & Constraints
- Ensure model names are `PascalCase` and explicitly mapped to `snake_case` plural table names via `@@map("table_name")`.
- Ensure column names are `camelCase` and mapped to `snake_case` via `@map("column_name")`.
- Define explicit foreign key relations with appropriate referential action:
  - `onDelete: Cascade` for dependent child items (e.g., `PropertyImage`, `PropertyAmenity`, `Favourite`).
  - `onDelete: Restrict` for historical records (e.g., `ViewingRequest` referring to `User` or `Property`).
- Add composite indexes for common filter combinations:
  ```prisma
  @@index([status, city, area])
  @@index([status, propertyType, price])
  ```
- Add composite unique constraints where duplicate entries must be prevented:
  ```prisma
  @@unique([userId, propertyId])
  ```

### Step 2: Update `backend/prisma/schema.prisma`
- Edit `backend/prisma/schema.prisma` with the new or updated model definitions, enums, and relations.

### Step 3: Validate Schema Syntax
- Run Prisma's built-in schema validator:
  ```bash
  cd backend && npx prisma validate
  ```
- Fix any syntax errors or broken relation references.

### Step 4: Create and Apply Migration in Development
- Generate the migration with a clear, descriptive slug in kebab-case:
  ```bash
  cd backend && npx prisma migrate dev --name <descriptive_change_name>
  ```
- Example: `npx prisma migrate dev --name add_viewing_request_model`

### Step 5: Review Generated SQL Migration
- Open and inspect the newly created SQL file in `backend/prisma/migrations/<timestamp>_<descriptive_change_name>/migration.sql`.
- Verify:
  - No unintended `DROP TABLE` or `DROP COLUMN` statements exist.
  - Foreign key constraints match intended referential actions.
  - Indexes and unique constraints are created.

### Step 6: Generate Updated Prisma Client
- Ensure the Prisma Client TypeScript artifacts are updated:
  ```bash
  cd backend && npx prisma generate
  ```

### Step 7: Update Application Layer Contracts
- Update Zod validation schemas in `backend/src/modules/<resource>/<resource>.schema.ts` to reflect the updated schema.
- Update TypeScript DTOs and interfaces.
- Update database seed files (`prisma/seed.ts`) or test factories if new required fields were added.

### Step 8: Verify Existing Tests
- Run database and API test suites to verify no breaking regressions were introduced:
  ```bash
  cd backend && npm test
  ```

---

## 5. Files or Systems Likely to Be Affected

- `backend/prisma/schema.prisma`
- `backend/prisma/migrations/*`
- `backend/src/modules/<resource>/*.schema.ts`
- `backend/src/modules/<resource>/*.service.ts`
- `backend/src/types/*.ts`
- `backend/prisma/seed.ts`
- Database tests in `backend/tests/`

---

## 6. Validation Requirements

- `npx prisma validate` passes with zero errors.
- `npx prisma migrate status` confirms database schema is in sync with migrations.
- TypeScript compiler (`npx tsc --noEmit`) passes across the entire backend.
- Tables, columns, and foreign keys follow `.agents/rules/database-schema.md` naming and indexing conventions.

---

## 7. Testing Requirements

1. **Relation Tests:** Verify that creating a child record with an invalid foreign key throws a database foreign key constraint violation.
2. **Unique Constraint Tests:** Verify that inserting duplicate records (e.g., duplicate email or duplicate favourite) throws a unique constraint error (P2002).
3. **Cascade / Restrict Tests:** Verify that deleting a property cascades to its images, but attempting to delete a user with active viewing requests is restricted.
4. **Soft Delete Verification:** Verify that archiving a property sets `status = ARCHIVED` and excludes it from public search queries.

---

## 8. Completion Criteria

- [ ] Schema changes are committed in `schema.prisma`.
- [ ] Migration SQL file exists in `prisma/migrations/`.
- [ ] Prisma Client is generated and types compile cleanly (`tsc --noEmit`).
- [ ] Zod schemas and service types are updated to match.
- [ ] All database and integration tests pass.

---

## 9. Common Mistakes to Avoid

- **Using `prisma db push`:** Never use `db push` in a tracked repository; always generate versioned migrations with `prisma migrate dev`.
- **Editing Applied Migrations:** Never modify an existing migration file that has already been committed or applied. Always create a new forward migration.
- **Missing Foreign Key Indexes:** PostgreSQL does not automatically index foreign key columns. Forgetting `@@index([foreignKey])` causes table scans on relational joins.
- **Missing `@@unique` on Join Tables:** Forgetting unique constraints on `[userId, propertyId]` allows duplicate favourites.
- **Destructive Column Additions:** Adding non-nullable columns without a `@default(...)` to a table with existing rows breaks migration execution.
