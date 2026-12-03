# Custom SQLite Constraints — House Rental Database

**Document Version:** 1.0.0  
**Target Engine:** SQLite (`backend/prisma/dev.db`)  
**ORM:** Prisma 5.10.2  
**Related Documents:** `docs/DATABASE-DESIGN.md` (v1.10.0), `backend/prisma/schema.prisma`

---

## 1. Overview & Architectural Rationale

Prisma ORM's schema definition language does not natively support SQLite table-level `CHECK` constraints or filtered partial unique indexes (`CREATE UNIQUE INDEX ... WHERE ...`). 

While informational comments are placed in `backend/prisma/schema.prisma` to document expected invariants for developers, **comments in `schema.prisma` have zero runtime or database engine effect**.

To enforce critical multi-tenant security boundaries and business rules at the database engine level, **four custom SQLite DDL constraints must be manually integrated into the generated Prisma migration file** prior to applying migrations to the database.

---

## 2. Inventory of Custom Constraints

### 2.1 Constraint 1: Exclusive Report Target (`CHECK` Constraint)

- **Target Table:** `reports`
- **Constraint Name:** `chk_report_exclusive_target`
- **Business Rule:** Every report filed on the platform must target exactly one entity: either a property or a user. It must never target both (ambiguous target) and never neither (orphaned report).
- **SQLite Syntax Requirement:** SQLite **does not support** adding check constraints via `ALTER TABLE ... ADD CONSTRAINT`. This constraint **must be declared inline** inside the `CREATE TABLE "reports"` statement before the closing parenthesis.
- **SQL Statement:**
  ```sql
  CONSTRAINT "chk_report_exclusive_target" CHECK (
      ("property_id" IS NOT NULL AND "reported_user_id" IS NULL) OR
      ("property_id" IS NULL AND "reported_user_id" IS NOT NULL)
  )
  ```

---

### 2.2 Constraint 2: Property Archive Invariant (`CHECK` Constraint)

- **Target Table:** `properties`
- **Constraint Name:** `chk_property_archive_invariant`
- **Business Rule:** A property's lifecycle status and soft-deletion timestamp must remain strictly synchronized:
  1. If `status = 'ARCHIVED'`, then `deleted_at IS NOT NULL`.
  2. If `status != 'ARCHIVED'`, then `deleted_at IS NULL`.
- **SQLite Syntax Requirement:** Must be placed **inline** inside the `CREATE TABLE "properties"` statement before the closing parenthesis.
- **SQL Statement:**
  ```sql
  CONSTRAINT "chk_property_archive_invariant" CHECK (
      ("status" = 'ARCHIVED' AND "deleted_at" IS NOT NULL) OR
      ("status" != 'ARCHIVED' AND "deleted_at" IS NULL)
  )
  ```

---

### 2.3 Constraint 3: Single Active Viewing Request (`Partial Unique Index`)

- **Target Table:** `viewing_requests`
- **Index Name:** `idx_unique_active_viewing_request`
- **Business Rule:** A prospective tenant may hold at most **one active viewing request** (`PENDING` or `ACCEPTED`) per property listing at any time. Once a viewing concludes (`COMPLETED`, `REJECTED`, or `CANCELLED`), the tenant is permitted to request a new inspection appointment.
- **SQLite Syntax Requirement:** Standalone partial unique index created **after** `viewing_requests` table creation.
- **SQL Statement:**
  ```sql
  CREATE UNIQUE INDEX IF NOT EXISTS idx_unique_active_viewing_request
  ON viewing_requests(tenant_id, property_id)
  WHERE status IN ('PENDING', 'ACCEPTED');
  ```

---

### 2.4 Constraint 4: Single Cover Image per Property (`Partial Unique Index`)

- **Target Table:** `property_images`
- **Index Name:** `idx_single_cover_image_per_property`
- **Business Rule:** A property listing may have at most **one primary cover image** (`is_cover = 1`). Additional photos must have `is_cover = 0`.
- **SQLite Syntax Requirement:** Standalone partial unique index created **after** `property_images` table creation.
- **SQL Statement:**
  ```sql
  CREATE UNIQUE INDEX IF NOT EXISTS idx_single_cover_image_per_property
  ON property_images(property_id)
  WHERE is_cover = 1;
  ```

---

## 3. Developer Migration Workflow: Where and How to Apply

When the project transitions from schema design to database migration execution, developers must follow this strict **8-step manual integration workflow**:

1. **Generate the migration file without applying it:**
   ```bash
   cd backend
   npx prisma migrate dev --create-only --name init_database_schema
   ```

2. **Open the newly generated migration file:**
   Locate `backend/prisma/migrations/<timestamp>_init_database_schema/migration.sql`.

3. **Check whether Prisma generated the two `CHECK` constraints:**
   Inspect the `CREATE TABLE "reports"` and `CREATE TABLE "properties"` statements. Prisma will not have generated them automatically.

4. **Insert the two inline `CHECK` constraints inside `CREATE TABLE`:**
   Add a comma before the closing parenthesis of each table definition, and insert the constraint definition:

   - **In `CREATE TABLE "reports"`:**
     ```sql
         CONSTRAINT "chk_report_exclusive_target" CHECK (
             ("property_id" IS NOT NULL AND "reported_user_id" IS NULL) OR
             ("property_id" IS NULL AND "reported_user_id" IS NOT NULL)
         )
     );
     ```

   - **In `CREATE TABLE "properties"`:**
     ```sql
         CONSTRAINT "chk_property_archive_invariant" CHECK (
             ("status" = 'ARCHIVED' AND "deleted_at" IS NOT NULL) OR
             ("status" != 'ARCHIVED' AND "deleted_at" IS NULL)
         )
     );
     ```

5. **Check whether Prisma generated the two partial unique indexes:**
   Inspect the bottom of `migration.sql`. Prisma only generates standard indexes without SQLite `WHERE` clauses.

6. **Append the two partial unique indexes at the end of `migration.sql`:**
   ```sql
   -- ==============================================================================
   -- Custom SQLite Partial Unique Indexes
   -- ==============================================================================
   
   -- 1. Active Viewing Request Constraint (max 1 active per tenant/property)
   CREATE UNIQUE INDEX IF NOT EXISTS idx_unique_active_viewing_request
   ON viewing_requests(tenant_id, property_id)
   WHERE status IN ('PENDING', 'ACCEPTED');

   -- 2. Single Cover Image Constraint (max 1 cover image per property)
   CREATE UNIQUE INDEX IF NOT EXISTS idx_single_cover_image_per_property
   ON property_images(property_id)
   WHERE is_cover = 1;
   ```

7. **Review the full `migration.sql` file:**
   Verify that all 4 custom constraints are present, syntax is valid SQLite, and no trailing commas break table definitions.

8. **Apply the reviewed migration:**
   ```bash
   npx prisma migrate dev
   ```

---

## 4. Critical Warning for Future SQLite Migrations

SQLite does not support altering existing columns or foreign keys directly. When future schema changes modify a table, Prisma generates a table-recreation migration using the temporary table pattern:
1. `CREATE TABLE "_prisma_new_<table_name>" (...)`
2. `INSERT INTO "_prisma_new_<table_name>" SELECT ... FROM "<table_name>"`
3. `DROP TABLE "<table_name>"`
4. `ALTER TABLE "_prisma_new_<table_name>" RENAME TO "<table_name>"`

> [!CAUTION]
> **Preserving Constraints During Table Recreations:**  
> When Prisma regenerates a table via `_prisma_new_*`, it **will drop** inline `CHECK` constraints and partial unique indexes unless developers re-insert them into the temporary table definition and re-append the index creation statements. Always inspect every migration file created with `--create-only`.
