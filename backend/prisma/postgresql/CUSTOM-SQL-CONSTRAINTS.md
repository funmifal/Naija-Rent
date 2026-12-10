# Custom PostgreSQL Constraints — House Rental Database

**Document Version:** 1.0.0
**Target Engine:** PostgreSQL (production)
**ORM:** Prisma 5.10.2
**Related Documents:** `docs/DATABASE-DESIGN.md` (v1.10.0), `backend/prisma/postgresql/schema.prisma`, `backend/prisma/CUSTOM-SQL-CONSTRAINTS.md` (SQLite equivalent)

---

## 1. Overview

This document is the PostgreSQL production equivalent of `backend/prisma/CUSTOM-SQL-CONSTRAINTS.md` (SQLite). The **same four business-critical constraints** must exist in both engines. Only the DDL syntax differs where required by the engine.

Prisma does not generate partial unique indexes or these CHECK constraints automatically in a way we rely on for this project, so they are included explicitly in the PostgreSQL baseline migration (`prisma/postgresql/migrations/20261210000000_init_postgresql_schema/migration.sql`).

---

## 2. Constraints (intent identical to SQLite)

### 2.1 `chk_report_exclusive_target` (CHECK on `reports`)
A report must target exactly one entity: a property XOR a reported user.

```sql
ALTER TABLE "reports"
ADD CONSTRAINT "chk_report_exclusive_target" CHECK (
    ("property_id" IS NOT NULL AND "reported_user_id" IS NULL) OR
    ("property_id" IS NULL AND "reported_user_id" IS NOT NULL)
);
```

### 2.2 `chk_property_archive_invariant` (CHECK on `properties`)
`ARCHIVED` status and `deleted_at` must be synchronized.

```sql
ALTER TABLE "properties"
ADD CONSTRAINT "chk_property_archive_invariant" CHECK (
    ("status" = 'ARCHIVED' AND "deleted_at" IS NOT NULL) OR
    ("status" != 'ARCHIVED' AND "deleted_at" IS NULL)
);
```

### 2.3 `idx_unique_active_viewing_request` (partial unique index)
At most one active (`PENDING`/`ACCEPTED`) viewing request per tenant per property.

```sql
CREATE UNIQUE INDEX IF NOT EXISTS "idx_unique_active_viewing_request"
ON "viewing_requests"("tenant_id", "property_id")
WHERE "status" IN ('PENDING', 'ACCEPTED');
```

### 2.4 `idx_single_cover_image_per_property` (partial unique index)
At most one cover image per property. **PostgreSQL boolean syntax uses `true` (not `1`).**

```sql
CREATE UNIQUE INDEX IF NOT EXISTS "idx_single_cover_image_per_property"
ON "property_images"("property_id")
WHERE "is_cover" = true;
```

---

## 3. Migration workflow (PostgreSQL)

1. Generate/review migration SQL against the PostgreSQL schema:
   ```bash
   cd backend
   npx prisma migrate diff --from-empty --to-schema-datamodel prisma/postgresql/schema.prisma --script
   ```
2. Ensure the 4 custom constraints above are present in the migration.
3. Apply in production with:
   ```bash
   npx prisma migrate deploy --schema prisma/postgresql/schema.prisma
   ```
4. For future schema changes, create a new migration under `prisma/postgresql/migrations/` using `prisma migrate diff` (or `migrate dev` against a disposable PostgreSQL dev DB) and **manually re-verify** these 4 constraints are preserved (especially on table recreations).

## 4. Parity rule

Any change to the four constraints in `prisma/CUSTOM-SQL-CONSTRAINTS.md` (SQLite) MUST be mirrored here and in the PostgreSQL migration, preserving identical business intent.
