# Database Schema Standards — House Rental

This document defines the schema rules, entity specifications, and migration guidelines for the **House Rental** database. The database is accessed exclusively through **Prisma ORM**.

> [!NOTE]
> **Database Provider Configuration:**
> For local development, automated testing, and foundational scaffolding, the project uses **SQLite** (`provider = "sqlite"` with `DATABASE_URL="file:./dev.db"`). For production deployments, Prisma can be re-targeted to **PostgreSQL**. All schema definitions must maintain Prisma best practices and referential integrity across supported providers.

---

## 1. Core Principles

1. **Prisma Exclusivity:** All database operations must go through Prisma Client. No unescaped raw SQL queries without explicit justification.
2. **Normalized Relational Design:** Maintain 3NF normalization. Avoid duplicate or redundant data fields (such as calculated totals or denormalized foreign strings) unless required for indexed performance.
3. **Explicit Referential Integrity:** All foreign key constraints must be declared with appropriate referential actions (`Cascade` vs `Restrict`).
4. **Defensive Indexing:** Index all foreign keys, status filters, and search columns to keep query latencies under 50ms.
5. **No Speculative Tables:** Only create models and fields specified in `PRD.md`. Do not add out-of-scope models (such as rental agreements, chat messages, or payment ledgers) to the MVP schema.

---

## 2. Naming Conventions

- **Models:** `PascalCase` singular in `schema.prisma` (e.g., `User`, `Property`, `ViewingRequest`), mapped to `snake_case` plural table names via `@@map("table_name")`.
- **Fields / Columns:** `camelCase` in `schema.prisma`, mapped to `snake_case` database columns via `@map("column_name")`.
- **Enums:** `PascalCase` in Prisma, with `UPPER_SNAKE_CASE` enum values.
- **Foreign Key Fields:** Suffix with `Id` (e.g., `ownerId`, `propertyId`, `tenantId`).

---

## 3. Entity Specifications (PRD Section 9)

### 3.1 Enums

```prisma
enum UserRole {
  TENANT
  LANDLORD
  AGENT
  ADMIN
}

enum PropertyType {
  APARTMENT
  HOUSE
  DUPLEX
  SELF_CONTAINED
  STUDIO
  ROOM
}

enum RentalPeriod {
  YEARLY
  MONTHLY
}

enum PropertyStatus {
  DRAFT
  PENDING_REVIEW
  PUBLISHED
  UNAVAILABLE
  RENTED
  REJECTED
  ARCHIVED
}

enum ViewingRequestStatus {
  PENDING
  ACCEPTED
  REJECTED
  CANCELLED
  COMPLETED
}

enum ReportStatus {
  PENDING
  UNDER_REVIEW
  RESOLVED
  DISMISSED
}

enum PaymentType {
  RENT
  APPLICATION_FEE
  VIEWING_FEE
  SECURITY_DEPOSIT
}

enum PaymentStatus {
  PENDING
  SUCCESSFUL
  FAILED
  CANCELLED
}
```

### 3.2 User Model
Represents all system actors: Tenants, Landlords, Agents, and Administrators.
- `id`: String (UUID or CUID, `@id @default(uuid())`)
- `email`: String (Unique, indexed, lowercase)
- `passwordHash`: String (`@map("password_hash")`)
- `name`: String
- `phone`: String?
- `role`: `UserRole` (`@default(TENANT)`)
- `avatarUrl`: String? (`@map("avatar_url")`)
- `isSuspended`: Boolean (`@default(false) @map("is_suspended")`)
- `createdAt`: DateTime (`@default(now()) @map("created_at")`)
- `updatedAt`: DateTime (`@updatedAt @map("updated_at")`)
- **Relations:**
  - `properties`: `Property[]` (properties owned by this user)
  - `viewingRequests`: `ViewingRequest[]` (viewings requested by this tenant)
  - `favourites`: `Favourite[]` (properties saved by this user)
  - `notifications`: `Notification[]`
  - `reportsCreated`: `Report[]` (reports filed by this user)

### 3.3 Property Model
Represents rental properties managed by Landlords or Agents.
- `id`: String (`@id @default(uuid())`)
- `ownerId`: String (`@map("owner_id")`, FK to `User.id`)
- `title`: String
- `description`: String (`@db.Text`)
- `propertyType`: `PropertyType` (`@map("property_type")`)
- `rentalPeriod`: `RentalPeriod` (`@default(YEARLY) @map("rental_period")`)
- `price`: Decimal (`@db.Decimal(12, 2)`) — price in Naira (NGN)
- `address`: String — specific address or approximate location
- `city`: String
- `area`: String
- `state`: String
- `latitude`: Float?
- `longitude`: Float?
- `bedrooms`: Int
- `bathrooms`: Int
- `status`: `PropertyStatus` (`@default(DRAFT)`)
- `createdAt`: DateTime (`@default(now()) @map("created_at")`)
- `updatedAt`: DateTime (`@updatedAt @map("updated_at")`)
- `deletedAt`: DateTime? (`@map("deleted_at")`) — for soft deletion/archiving
- **Relations:**
  - `owner`: `User` (`@relation(fields: [ownerId], references: [id], onDelete: Restrict)`)
  - `images`: `PropertyImage[]`
  - `amenities`: `PropertyAmenity[]`
  - `favourites`: `Favourite[]`
  - `viewingRequests`: `ViewingRequest[]`
- **Indexes:**
  - `@@index([ownerId])`
  - `@@index([status, city, area])`
  - `@@index([status, propertyType, price])`
  - `@@index([status, bedrooms, bathrooms])`
  - `@@index([status, createdAt(sort: Desc)])`

### 3.4 PropertyImage Model
Represents uploaded photos associated with a property.
- `id`: String (`@id @default(uuid())`)
- `propertyId`: String (`@map("property_id")`, FK to `Property.id`)
- `imageUrl`: String (`@map("image_url")`)
- `displayOrder`: Int (`@default(0) @map("display_order")`)
- `isCover`: Boolean (`@default(false) @map("is_cover")`)
- `createdAt`: DateTime (`@default(now()) @map("created_at")`)
- **Relations:**
  - `property`: `Property` (`@relation(fields: [propertyId], references: [id], onDelete: Cascade)`)
- **Indexes:**
  - `@@index([propertyId, displayOrder])`

### 3.5 Amenity & PropertyAmenity Models
Represents features (e.g., "Borehole Water", "24/7 Electricity", "Security Guard", "Fitted Kitchen").
- **Amenity:**
  - `id`: String (`@id @default(uuid())`)
  - `name`: String (`@unique`) — normalized name
  - `createdAt`: DateTime (`@default(now()) @map("created_at")`)
- **PropertyAmenity (Explicit Join Model):**
  - `propertyId`: String (`@map("property_id")`, FK to `Property.id`)
  - `amenityId`: String (`@map("amenity_id")`, FK to `Amenity.id`)
  - `@@id([propertyId, amenityId])`
  - Relations:
    - `property`: `Property` (`@relation(fields: [propertyId], references: [id], onDelete: Cascade)`)
    - `amenity`: `Amenity` (`@relation(fields: [amenityId], references: [id], onDelete: Cascade)`)

### 3.6 Favourite Model
Represents properties bookmarked by an authenticated tenant.
- `id`: String (`@id @default(uuid())`)
- `userId`: String (`@map("user_id")`, FK to `User.id`)
- `propertyId`: String (`@map("property_id")`, FK to `Property.id`)
- `createdAt`: DateTime (`@default(now()) @map("created_at")`)
- **Constraints & Indexes:**
  - `@@unique([userId, propertyId])` — prevents duplicate favourites
  - `@@index([userId])`
  - `@@index([propertyId])`
- **Relations:**
  - `user`: `User` (`@relation(fields: [userId], references: [id], onDelete: Cascade)`)
  - `property`: `Property` (`@relation(fields: [propertyId], references: [id], onDelete: Cascade)`)

### 3.7 ViewingRequest Model
Represents inspection appointments requested by a tenant.
- `id`: String (`@id @default(uuid())`)
- `propertyId`: String (`@map("property_id")`, FK to `Property.id`)
- `tenantId`: String (`@map("tenant_id")`, FK to `User.id`)
- `requestedDate`: DateTime (`@map("requested_date")`)
- `requestedTime`: String (`@map("requested_time")`) — e.g. "10:00 AM", "14:30"
- `message`: String? (`@db.Text`)
- `status`: `ViewingRequestStatus` (`@default(PENDING)`)
- `hostNotes`: String? (`@db.Text @map("host_notes")`) — landlord/agent response note
- `createdAt`: DateTime (`@default(now()) @map("created_at")`)
- `updatedAt`: DateTime (`@updatedAt @map("updated_at")`)
- **Relations:**
  - `property`: `Property` (`@relation(fields: [propertyId], references: [id], onDelete: Restrict)`)
  - `tenant`: `User` (`@relation(fields: [tenantId], references: [id], onDelete: Restrict)`)
- **Indexes:**
  - `@@index([tenantId, status])`
  - `@@index([propertyId, status])`

### 3.8 Notification Model
System notifications for users (viewing request updates, property status changes).
- `id`: String (`@id @default(uuid())`)
- `userId`: String (`@map("user_id")`, FK to `User.id`)
- `type`: String — e.g., `VIEWING_REQUEST_STATUS`, `PROPERTY_UPDATE`, `SYSTEM`
- `title`: String
- `message`: String (`@db.Text`)
- `data`: Json? — optional payload (e.g. `{ propertyId, viewingRequestId }`)
- `readAt`: DateTime? (`@map("read_at")`)
- `createdAt`: DateTime (`@default(now()) @map("created_at")`)
- **Relations:**
  - `user`: `User` (`@relation(fields: [userId], references: [id], onDelete: Cascade)`)
- **Indexes:**
  - `@@index([userId, readAt])`

### 3.9 Report Model
Enables tenants or users to flag inappropriate or fraudulent listings or accounts.
- `id`: String (`@id @default(uuid())`)
- `reporterId`: String (`@map("reporter_id")`, FK to `User.id`)
- `propertyId`: String? (`@map("property_id")`, FK to `Property.id`)
- `reportedUserId`: String? (`@map("reported_user_id")`, FK to `User.id`)
- `reason`: String
- `description`: String (`@db.Text`)
- `status`: `ReportStatus` (`@default(PENDING)`)
- `createdAt`: DateTime (`@default(now()) @map("created_at")`)
- `updatedAt`: DateTime (`@updatedAt @map("updated_at")`)
- **Indexes:**
  - `@@index([status])`
  - `@@index([reporterId])`

### 3.10 Payment Model (Billing & Flutterwave)
Represents financial transactions processed via Flutterwave for rent, deposits, or application fees.
- `id`: String (`@id @default(uuid())`)
- `userId`: String (`@map("user_id")`, FK to `User.id`)
- `propertyId`: String? (`@map("property_id")`, FK to `Property.id`)
- `viewingRequestId`: String? (`@map("viewing_request_id")`, FK to `ViewingRequest.id`)
- `amount`: Decimal (`@db.Decimal(12, 2)`) — amount in Naira
- `currency`: String (`@default("NGN")`)
- `paymentType`: `PaymentType` (`@map("payment_type")`)
- `status`: `PaymentStatus` (`@default(PENDING)`)
- `reference`: String (`@unique`) — unique internal transaction reference (`tx_ref`)
- `flutterwaveTransactionId`: String? (`@unique @map("flutterwave_transaction_id")`)
- `paymentMethod`: String? (`@map("payment_method")`) — card, banktransfer, ussd
- `metadata`: Json? — customer details, property title, breakdown
- `paidAt`: DateTime? (`@map("paid_at")`)
- `createdAt`: DateTime (`@default(now()) @map("created_at")`)
- `updatedAt`: DateTime (`@updatedAt @map("updated_at")`)
- **Relations:**
  - `user`: `User` (`@relation(fields: [userId], references: [id], onDelete: Restrict)`)
  - `property`: `Property?` (`@relation(fields: [propertyId], references: [id], onDelete: SetNull)`)
- **Indexes:**
  - `@@index([userId, status])`
  - `@@index([propertyId])`
  - `@@index([status, createdAt(sort: Desc)])`

---

## 4. Referential Actions & Data Integrity Rules

1. **Child Records Cascade:** When a `Property` is deleted, its images (`PropertyImage`) and amenity links (`PropertyAmenity`) must cascade delete (`onDelete: Cascade`).
2. **History Preserved:** When a `User` or `Property` has associated `ViewingRequest` records, prevent hard deletion (`onDelete: Restrict`) to preserve booking audit trails.
3. **Soft Deletion for Properties:** In production, properties are not deleted via `DELETE FROM properties`; instead, set `status = ARCHIVED` and populate `deletedAt = NOW()`.
4. **Unique Integrity:** Composite unique constraint on `Favourite([userId, propertyId])` prevents duplicate records at the database engine level.

---

## 5. Migration Workflow & Safety Rules

1. **Development Migrations:** Always create migrations using:
   ```bash
   npx prisma migrate dev --name <descriptive_slug>
   ```
2. **Never Edit Past Migrations:** Once a migration file has been applied and committed to Git, it is immutable. Subsequent changes must be made via a new migration.
3. **No `db push` in Production:** `prisma db push` is forbidden in staging and production environments. Only versioned migrations (`prisma migrate deploy`) are allowed.
4. **Zero-Downtime Safe Schema Evolution:**
   - When adding a new column to an existing table, ensure it is either nullable (`?`) or has a safe `@default(...)`.
   - Never drop columns that active code relies upon in a single step. Follow the expand-and-contract pattern.
5. **Verify Generated SQL:** Always inspect the generated SQL file in `prisma/migrations/` before committing to ensure no unintended table drops or table locks are introduced.
