# House Rental — Database Architecture & Schema Design

**Document Version:** 1.10.0  
**Status:** AWAITING FINAL USER APPROVAL — NO DATABASE MODELS CREATED  
**Role:** Senior Database Architect  
**Project:** House Rental Application  
**Primary Source Documents:** `PRD.md`, `AGENTS.md`, `.agents/rules/database-schema.md`, `.agents/rules/security.md`

---

## 1. Database Overview

The House Rental database is architected to power a secure, transparent, and resilient property rental marketplace connecting prospective tenants with property owners and agents across Nigeria.

### 1.1 Technology Architecture
- **Database Engine:** SQLite (exclusive database engine for the MVP) configured at `backend/prisma/dev.db` via `DATABASE_URL="file:./dev.db"`.
- **ORM:** Prisma ORM (v5.10.2).
- **Backend Stack:** Node.js (v20 LTS), Express.js, TypeScript (strict mode).
- **Client Security:** Mobile access/refresh tokens stored securely via `expo-secure-store`.
- **Password Hashing:** **Argon2id** exclusively, configured per OWASP standards (64 MiB memory cost, 3 iterations, 4 parallelism threads, 16-byte random salt).
- **Application Timezone:** `Africa/Lagos` (WAT, UTC+1). All timestamps are stored internally as UTC and projected in `Africa/Lagos` time on client interfaces.

### 1.2 Core Architectural Principles
1. **Third Normal Form (3NF) Relational Normalization:** Features/amenities, gallery photos, session tokens, and tenant bookmarks are separated into dedicated relational entities to eliminate data duplication.
2. **Prisma & SQLite Type Compatibility:** Because SQLite does not support native `enum` database types, all categorical status and role fields are represented as `String` in the Prisma schema, with strict validation enforced by Zod schemas at API boundaries and TypeScript string unions in service layers.
3. **Mandatory Admin Listing Moderation:** Every listing created by a landlord or agent must be submitted for administrative review (`PENDING_REVIEW`) and cannot become discoverable in public search results until an administrator approves it (`PUBLISHED`).
4. **Prevention of Moderation Bypass on Listing Edits:** Publicly visible listing attributes cannot be modified on a live `PUBLISHED` listing without admin approval. Proposed edits are staged in a versioned, strictly validated `pendingChanges` JSON payload on the property record while the live listing continues to safely serve previously approved content until approved.
5. **Strict Pending Edit Concurrency & Decision Lifecycle:** Only one pending edit submission is permitted per property at any given time. Atomic compare-and-set (CAS) updates (`UPDATE ... WHERE pending_changes = ...`) serve as the definitive engine-level concurrency guard preventing race conditions among submissions, owner withdrawals, administrator approvals, and administrator rejections. Status transitions (`RENTED`, `UNAVAILABLE`, `REJECTED`, `ARCHIVED`) handle `pendingChanges` deterministically, guaranteeing that unapproved edits are never silently published.
6. **Explicit Defense-in-Depth Authorization Boundaries:** Authorization is enforced at the Express route middleware layer and verified inside the service layer. Client-supplied IDs never determine permissions. Listing mutations and pending edits are restricted to authenticated owners with role `LANDLORD` or `AGENT`. Moderation actions are restricted to authenticated users with role `ADMIN`.
7. **Privacy by Design (Dual-Tier Address & Coordinate Protection):** Public feeds expose only generalized locality descriptions (`displayAddress`) and approximate fuzzed map coordinates (`approxLatitude`, `approxLongitude`). Specific building/unit addresses (`exactAddress`) and precise coordinates (`exactLatitude`, `exactLongitude`) are strictly restricted to verified owners (`LANDLORD`/`AGENT`), administrators (`ADMIN`), and the specific authenticated tenant with a confirmed (`ACCEPTED`) viewing appointment for that property.
8. **Owner-Centric Agent Listings:** Landlords and agents manage listings created under their own individual accounts (`Property.ownerId`). Agents do not manage listings created by other accounts, avoiding delegation complexity in the MVP.
9. **Tenant-Only Favourites:** Bookmarks/favourites are restricted exclusively to `TENANT` accounts. Landlords, agents, and administrators cannot bookmark properties as ordinary tenants.
10. **Active Viewing Request Constraint:** A tenant may hold at most one active viewing request (`PENDING` or `ACCEPTED`) per property at any time. Once an appointment is inactive (`REJECTED`, `CANCELLED`, `COMPLETED`), the tenant is free to submit a new request. This is enforced via an atomic SQLite partial unique index.
11. **Single Cover Image Enforcement:** A property may have at most one designated cover image (`isCover = true`), enforced via a database-level partial unique index.
12. **Exclusive Report Targeting with Referential Integrity:** Every report must target exactly one entity: either a property or a user, never both and never neither. To prevent orphaned reports with both targets null, foreign keys enforce `onDelete: Restrict`. Entities linked to reports are preserved via soft deletion (`ARCHIVED` for properties, `isSuspended` for users), preserving audit integrity.
13. **Strict Archive Invariant:** A property's lifecycle status and soft-deletion timestamp are strictly bound: `status = 'ARCHIVED'` requires `deletedAt IS NOT NULL`, while all active statuses require `deletedAt IS NULL`. Enforced via database `CHECK` constraint and application validation.
14. **Moderation Audit Scope (Latest Decision Only):** Fields on `Property` (`reviewedById`, `reviewedAt`, `rejectionReason`) record the *latest* moderation outcome rather than an append-only historical log, satisfying the MVP PRD without unnecessary table overhead.

---

## 2. Entity Definitions

The House Rental MVP data model comprises **11 core entities**:

```text
┌─────────────────┐       ┌──────────────────────┐       ┌──────────────────────┐
│      User       │───┬──<│     RefreshToken     │       │       Amenity        │
└─────────────────┘   │   └──────────────────────┘       └──────────────────────┘
   │      │           │                                             │
   │      │ (owner)   ├──<┌──────────────────────┐                  │
   │      ▼           │   │  PasswordResetToken  │                  ▼
   │ ┌─────────────┐  │   └──────────────────────┘       ┌──────────────────────┐
   │ │  Property   │  │                                  │   PropertyAmenity    │
   │ └─────────────┘  ├──<┌──────────────────────┐       └──────────────────────┘
   │      │           │   │     Notification     │                  ▲
   │      ├──┬────────┼───┴──────────────────────┘                  │
   │      │  │        │                                             │
   │      │  │ (fav)  ├──<┌──────────────────────┐                  │
   │      │  │        │   │        Report        │                  │
   │      │  │        │   └──────────────────────┘                  │
   │      │  │        │        ▲                                    │
   │      │  │        │        │ (reportedUser)                     │
   │      │  │        └────────┼────────────────────────────────────┘
   │      │  │                 │
   │      │  │ (requests)      ▼ (favourites: TENANT only)
   │      │  ├───<┌──────────────────────┐
   │      │  │    │      Favourite       │
   │      │  │    └──────────────────────┘
   │      │  │
   │      │  │ (requests)
   │      │  ├───<┌──────────────────────┐
   │      │  │    │    ViewingRequest    │
   │      │  │    └──────────────────────┘
   │      │  │
   │      │  │ (images)
   │      │  ├───<┌──────────────────────┐
   │      │  │    │    PropertyImage     │
   │      │  │    └──────────────────────┘
   │      │  │
   │      │  │ (amenities)
   │      │  └───<┌──────────────────────┐
   │      │       │   PropertyAmenity    │
   │      │       └──────────────────────┘
   │      │
   │      │ (reports)
   │      └──────<┌──────────────────────┐
   │              │        Report        │
   │              └──────────────────────┘
```

The 11 core entities are:
1. **`User`:** Identity and profile model for Tenants, Landlords, Agents, and Administrators.
2. **`RefreshToken`:** Session management supporting cryptographic token rotation, session family tracking, and reuse attack detection.
3. **`PasswordResetToken`:** Cryptographically secure, time-limited (15-minute) token model for password recovery.
4. **`Property`:** Rental listings with pricing, dual address privacy levels, fuzzed/exact coordinates, latest moderation audit records, staged edit payload (`pendingChanges`), specifications, and availability states.
5. **`PropertyImage`:** Gallery images with display sequence order and single cover photo enforcement.
6. **`Amenity`:** Master catalog of standardized property features (e.g., 24/7 Power, Borehole, Pool).
7. **`PropertyAmenity`:** Normalized join table linking properties to amenities.
8. **`Favourite`:** Bookmarked properties saved strictly by authenticated `TENANT` users.
9. **`ViewingRequest`:** Scheduled physical inspection appointments with unified timestamp and active status tracking.
10. **`Notification`:** System alerts notifying users of booking confirmations, moderation decisions, and listing updates.
11. **`Report`:** Safety and scam prevention entity for flagging fraudulent listings or abusive accounts with exclusive targeting rules and restricted deletion.

---

## 3. Field Definitions & SQLite Type Mapping

Because SQLite does not support native `enum` declarations, all categorical fields are defined as `String` in the Prisma schema, with allowed values strictly documented here and validated at runtime using Zod schemas.

### 3.1 User (`users`)
Represents all system actors across the 4 roles (`TENANT`, `LANDLORD`, `AGENT`, `ADMIN`).

| Field | Prisma Type | SQLite DB Type | Modifiers / Default | Description & Allowed Values |
| :--- | :--- | :--- | :--- | :--- |
| `id` | `String` | `TEXT` | `@id @default(uuid())` | Globally unique UUIDv4 identifier preventing user enumeration. |
| `email` | `String` | `TEXT` | `@unique` | Normalized lowercase email address. Primary authentication key. |
| `passwordHash` | `String` | `TEXT` | Required | Secure **Argon2id** cryptographic hash (OWASP: 64 MiB memory, 3 iterations, 4 parallelism threads). Plaintext passwords are never stored. |
| `name` | `String` | `TEXT` | Required | Full legal or display name. |
| `phone` | `String?` | `TEXT` | Optional | E.164 formatted telephone number for tour coordination. |
| `role` | `String` | `TEXT` | `@default("TENANT")` | **Allowed values:** `"TENANT"`, `"LANDLORD"`, `"AGENT"`, `"ADMIN"`. Enforced via Zod. |
| `avatarUrl` | `String?` | `TEXT` | Optional | Secure HTTPS URL for profile photo. |
| `isSuspended` | `Boolean` | `INTEGER` | `@default(false)` | Administrative suspension flag immediately blocking compromised or reported users without deleting audit records. |
| `createdAt` | `DateTime` | `DATETIME` | `@default(now())` | Account creation timestamp in UTC. |
| `updatedAt` | `DateTime` | `DATETIME` | `@updatedAt` | Last modification timestamp in UTC. |

---

### 3.2 RefreshToken (`refresh_tokens`)
Cryptographic token rotation and session tracking (`security.md`).

| Field | Prisma Type | SQLite DB Type | Modifiers / Default | Description & Allowed Values |
| :--- | :--- | :--- | :--- | :--- |
| `id` | `String` | `TEXT` | `@id @default(uuid())` | Unique token identifier. |
| `userId` | `String` | `TEXT` | Required | Foreign Key referencing `User.id`. |
| `tokenHash` | `String` | `TEXT` | `@unique` | SHA-256 digest of bearer token. Prevents database leaks from yielding valid tokens. |
| `family` | `String` | `TEXT` | Required | Session lineage UUID. If a rotated token is replayed, the entire family is revoked. |
| `isRevoked` | `Boolean` | `INTEGER` | `@default(false)` | Explicit revocation flag set upon rotation or logout. |
| `deviceInfo` | `String?` | `TEXT` | Optional | User-Agent or device model for session audit display. |
| `ipAddress` | `String?` | `TEXT` | Optional | Client IP address at issuance. |
| `expiresAt` | `DateTime` | `DATETIME` | Required | Hard expiration timestamp (maximum 7 days from issuance). |
| `createdAt` | `DateTime` | `DATETIME` | `@default(now())` | Issuance timestamp in UTC. |
| `updatedAt` | `DateTime` | `DATETIME` | `@updatedAt` | Rotation timestamp in UTC. |

---

### 3.3 PasswordResetToken (`password_reset_tokens`)
Time-limited, single-use password recovery tokens (PRD Section 11).

| Field | Prisma Type | SQLite DB Type | Modifiers / Default | Description & Allowed Values |
| :--- | :--- | :--- | :--- | :--- |
| `id` | `String` | `TEXT` | `@id @default(uuid())` | Unique identifier. |
| `userId` | `String` | `TEXT` | Required | Foreign Key referencing `User.id`. |
| `tokenHash` | `String` | `TEXT` | `@unique` | SHA-256 digest of 32-byte cryptographically secure random token string. |
| `isUsed` | `Boolean` | `INTEGER` | `@default(false)` | Single-use consumption flag preventing replay attacks. |
| `expiresAt` | `DateTime` | `DATETIME` | Required | Strict **15-minute** expiration window in UTC. |
| `createdAt` | `DateTime` | `DATETIME` | `@default(now())` | Generation timestamp in UTC. |

---

### 3.4 Property (`properties`)
The central marketplace listing entity with dual address/coordinate privacy, staged edit payloads, latest moderation audit fields, specifications, and availability states.

| Field | Prisma Type | SQLite DB Type | Modifiers / Default | Description & Allowed Values |
| :--- | :--- | :--- | :--- | :--- |
| `id` | `String` | `TEXT` | `@id @default(uuid())` | Unique listing identifier. |
| `ownerId` | `String` | `TEXT` | Required | FK referencing `User.id`. Identifies the landlord or agent account managing the listing. |
| `title` | `String` | `TEXT` | Required | Listing headline (10 to 120 characters). |
| `description`| `String` | `TEXT` | Required | Comprehensive property description, terms, and conditions. |
| `propertyType`| `String` | `TEXT` | Required | **Allowed values:** `"APARTMENT"`, `"HOUSE"`, `"DUPLEX"`, `"TERRACE"`, `"STUDIO"`, `"PENTHOUSE"`, `"COMMERCIAL"`. |
| `rentalPeriod`| `String` | `TEXT` | `@default("YEARLY")`| **Allowed values:** `"YEARLY"`, `"MONTHLY"`. |
| `price` | `Int` | `INTEGER` | Required | Price in Nigerian Naira (`NGN`). Using `Int` eliminates decimal roundoff errors. |
| `displayAddress`| `String` | `TEXT` | Required | **Public generalized location** (e.g., "Off Admiralty Way, Lekki Phase 1"). Visible in public search feeds. |
| `exactAddress`| `String` | `TEXT` | Required | **Private exact address** (e.g., "Flat 4B, Plot 12, Block 8, Admiralty Way"). Disclosed only to authorized owners, admins, and tenants with an `ACCEPTED` viewing. |
| `neighborhood`| `String` | `TEXT` | Required | Locality name (e.g., "Lekki Phase 1", "Maitama"). Core search filter. |
| `city` | `String` | `TEXT` | Required | City name (e.g., "Lagos", "Abuja"). Primary geographic boundary. |
| `state` | `String` | `TEXT` | Required | State name (e.g., "Lagos State", "FCT"). Regional grouping. |
| `approxLatitude`| `Float?`| `REAL` | Optional | **Public fuzzed coordinate** for map clustering. Safe for public API responses. Paired with `approxLongitude`. |
| `approxLongitude`| `Float?`| `REAL` | Optional | **Public fuzzed coordinate** for map clustering. Safe for public API responses. Paired with `approxLatitude`. |
| `exactLatitude` | `Float?`| `REAL` | Optional | **Private exact coordinate** for GPS navigation. Disclosed only after viewing acceptance. Paired with `exactLongitude`. |
| `exactLongitude`| `Float?`| `REAL` | Optional | **Private exact coordinate** for GPS navigation. Disclosed only after viewing acceptance. Paired with `exactLatitude`. |
| `bedrooms` | `Int` | `INTEGER` | Required | Bedroom count. Core search filter. |
| `bathrooms` | `Int` | `INTEGER` | Required | Full bathroom count. |
| `toilets` | `Int` | `INTEGER` | `@default(1)` | Guest and en-suite toilet count. |
| `isFurnished`| `Boolean` | `INTEGER` | `@default(false)` | Furnishing status flag. |
| `isServiced` | `Boolean` | `INTEGER` | `@default(false)` | Serviced estate flag (generator power, security guard, waste management). |
| `status` | `String` | `TEXT` | `@default("DRAFT")` | **Allowed values:** `"DRAFT"`, `"PENDING_REVIEW"`, `"PUBLISHED"`, `"UNAVAILABLE"`, `"RENTED"`, `"REJECTED"`, `"ARCHIVED"`. |
| `featured` | `Boolean` | `INTEGER` | `@default(false)` | Spotlight promotional flag. |
| `verified` | `Boolean` | `INTEGER` | `@default(false)` | Physical due-diligence badge. Distinct from listing moderation approval. |
| `reviewedById`| `String?` | `TEXT` | Optional | FK referencing `User.id` (Admin). Captures the administrator who made the **latest moderation decision**. |
| `reviewedAt` | `DateTime?`| `DATETIME` | Optional | UTC timestamp when the **latest moderation decision** occurred. |
| `rejectionReason`| `String?`| `TEXT` | Optional | Explanatory feedback provided by admin for the **latest rejection decision**. Overwritten upon subsequent review. |
| `pendingChanges`| `String?`| `TEXT` | Optional | **Staged versioned JSON payload** containing proposed edits to public fields awaiting admin moderation. `NULL` when no edits are pending. Strictly max 1 in-flight submission. |
| `createdAt` | `DateTime` | `DATETIME` | `@default(now())` | UTC creation timestamp. |
| `updatedAt` | `DateTime` | `DATETIME` | `@updatedAt` | UTC last updated timestamp. |
| `deletedAt` | `DateTime?`| `DATETIME` | Optional | Soft deletion timestamp in UTC. **Mandatory when `status = 'ARCHIVED'`; must be `NULL` for all non-archived statuses.** |

---

### 3.5 PropertyImage (`property_images`)
Property gallery photos uploaded to CDN storage.

| Field | Prisma Type | SQLite DB Type | Modifiers / Default | Description & Allowed Values |
| :--- | :--- | :--- | :--- | :--- |
| `id` | `String` | `TEXT` | `@id @default(uuid())` | Unique photo identifier. |
| `propertyId` | `String` | `TEXT` | Required | Foreign Key referencing `Property.id`. |
| `imageUrl` | `String` | `TEXT` | Required | HTTPS CDN image URL. |
| `displayOrder`| `Int` | `INTEGER` | `@default(0)` | Sorting sequence index for mobile image carousels. |
| `isCover` | `Boolean` | `INTEGER` | `@default(false)` | Flag indicating primary thumbnail photo. Max 1 true per property enforced via database index. |
| `createdAt` | `DateTime` | `DATETIME` | `@default(now())` | Upload timestamp in UTC. |

---

### 3.6 Amenity (`amenities`) & PropertyAmenity (`property_amenities`)
Normalized master features catalog and many-to-many join table.

#### Amenity
| Field | Prisma Type | SQLite DB Type | Modifiers / Default | Description & Allowed Values |
| :--- | :--- | :--- | :--- | :--- |
| `id` | `String` | `TEXT` | `@id @default(uuid())` | Unique amenity identifier. |
| `name` | `String` | `TEXT` | `@unique` | Standardized feature name (e.g., "24/7 Power", "Swimming Pool"). Prevents duplicates. |
| `icon` | `String?` | `TEXT` | Optional | UI icon identifier (e.g., "shield", "zap"). |
| `createdAt` | `DateTime` | `DATETIME` | `@default(now())` | Seed timestamp in UTC. |

#### PropertyAmenity (Join Table)
| Field | Prisma Type | SQLite DB Type | Modifiers / Default | Description & Allowed Values |
| :--- | :--- | :--- | :--- | :--- |
| `propertyId` | `String` | `TEXT` | Required | FK referencing `Property.id`. |
| `amenityId` | `String` | `TEXT` | Required | FK referencing `Amenity.id`. |

*Composite Primary Key:* `@@id([propertyId, amenityId])` prevents duplicate assignments.

---

### 3.7 Favourite (`favourites`)
Tenants' saved property bookmarks. Restricted strictly to prospective tenants (`TENANT` role).

| Field | Prisma Type | SQLite DB Type | Modifiers / Default | Description & Allowed Values |
| :--- | :--- | :--- | :--- | :--- |
| `id` | `String` | `TEXT` | `@id @default(uuid())` | Unique bookmark identifier. |
| `userId` | `String` | `TEXT` | Required | FK referencing `User.id` (Tenant only). |
| `propertyId` | `String` | `TEXT` | Required | FK referencing `Property.id`. |
| `createdAt` | `DateTime` | `DATETIME` | `@default(now())` | Bookmark timestamp in UTC. |

*Composite Unique Constraint:* `@@unique([userId, propertyId])` prevents duplicate saves.  
*Role Enforcement:* Only authenticated users with `role === 'TENANT'` may create, view, or delete records in this table. Landlords, agents, and administrators cannot bookmark listings.

---

### 3.8 ViewingRequest (`viewing_requests`)
Physical inspection appointments with unified timestamp representation.

| Field | Prisma Type | SQLite DB Type | Modifiers / Default | Description & Allowed Values |
| :--- | :--- | :--- | :--- | :--- |
| `id` | `String` | `TEXT` | `@id @default(uuid())` | Unique appointment identifier. |
| `propertyId` | `String` | `TEXT` | Required | FK referencing `Property.id`. |
| `tenantId` | `String` | `TEXT` | Required | FK referencing `User.id` (Tenant). |
| `requestedAt` | `DateTime` | `DATETIME` | Required | **Unified exact appointment date & time** stored in UTC. Displayed on clients in `Africa/Lagos` timezone. |
| `message` | `String?` | `TEXT` | Optional | Tenant's inspection questions or notes. |
| `status` | `String` | `TEXT` | `@default("PENDING")`| **Allowed values:** `"PENDING"`, `"ACCEPTED"`, `"REJECTED"`, `"CANCELLED"`, `"COMPLETED"`. |
| `hostNotes` | `String?` | `TEXT` | Optional | Landlord/agent response feedback (e.g., "Confirmed: Meet at security gate"). |
| `createdAt` | `DateTime` | `DATETIME` | `@default(now())` | Submission timestamp in UTC. |
| `updatedAt` | `DateTime` | `DATETIME` | `@updatedAt` | Status change timestamp in UTC. |

---

### 3.9 Notification (`notifications`)
In-app system alerts for booking confirmations and moderation updates.

| Field | Prisma Type | SQLite DB Type | Modifiers / Default | Description & Allowed Values |
| :--- | :--- | :--- | :--- | :--- |
| `id` | `String` | `TEXT` | `@id @default(uuid())` | Unique notification identifier. |
| `userId` | `String` | `TEXT` | Required | FK referencing `User.id` (Recipient). |
| `type` | `String` | `TEXT` | Required | **Allowed values:** `"LISTING_APPROVED"`, `"LISTING_REJECTED"`, `"VIEWING_REQUESTED"`, `"VIEWING_ACCEPTED"`, `"VIEWING_REJECTED"`, `"VIEWING_CANCELLED"`, `"SYSTEM"`. |
| `title` | `String` | `TEXT` | Required | Headline text for in-app alert or push notification. |
| `message` | `String` | `TEXT` | Required | Detailed notification text. |
| `data` | `String?` | `TEXT` | Optional | Stringified JSON payload (e.g., `{"propertyId":"...","requestId":"..."}`). |
| `readAt` | `DateTime?`| `DATETIME` | Optional | Nullable UTC timestamp. `null` indicates unread notification. |
| `createdAt` | `DateTime` | `DATETIME` | `@default(now())` | Dispatch timestamp in UTC. |

---

### 3.10 Report (`reports`)
Safety mechanism for flagging fraudulent listings or abusive accounts with exclusive targeting rules.

| Field | Prisma Type | SQLite DB Type | Modifiers / Default | Description & Allowed Values |
| :--- | :--- | :--- | :--- | :--- |
| `id` | `String` | `TEXT` | `@id @default(uuid())` | Unique report identifier. |
| `reporterId` | `String` | `TEXT` | Required | FK referencing `User.id` (The reporting user). `onDelete: Restrict`. |
| `propertyId` | `String?` | `TEXT` | Optional | FK referencing `Property.id` (if reporting a listing). `onDelete: Restrict`. |
| `reportedUserId`| `String?`| `TEXT` | Optional | FK referencing `User.id` (if reporting a user). `onDelete: Restrict`. |
| `reason` | `String` | `TEXT` | Required | Category code (e.g., "SCAM_FRAUD", "MISLEADING_PHOTOS", "HARASSMENT"). |
| `description`| `String` | `TEXT` | Required | Explanatory evidence provided by the reporter. |
| `status` | `String` | `TEXT` | `@default("PENDING")`| **Allowed values:** `"PENDING"`, `"UNDER_REVIEW"`, `"RESOLVED"`, `"DISMISSED"`. |
| `createdAt` | `DateTime` | `DATETIME` | `@default(now())` | Incident report timestamp in UTC. |
| `updatedAt` | `DateTime` | `DATETIME` | `@updatedAt` | Administrative resolution timestamp in UTC. |

*Exclusive Target Invariant:* A report must target exactly one entity. Enforced at the engine level via SQLite table-level `CHECK` constraint declared directly inside `CREATE TABLE "reports"`.

---

## 4. Entity Relationships & Foreign Key Actions

```text
┌───────────────────┬───────────────────┬───────────────────┬─────────────────┐
│ Parent Entity     │ Cardinality       │ Child Entity      │ OnDelete Action │
├───────────────────┼───────────────────┼───────────────────┼─────────────────┤
│ User (Owner)      │ 1 to Many         │ Property          │ RESTRICT        │
│ User (Admin)      │ 1 to Many         │ Property (Review) │ SET NULL        │
│ User (Tenant)     │ 1 to Many         │ ViewingRequest    │ RESTRICT        │
│ User (Tenant only)│ 1 to Many         │ Favourite         │ CASCADE         │
│ User              │ 1 to Many         │ RefreshToken      │ CASCADE         │
│ User              │ 1 to Many         │ PasswordResetToken│ CASCADE         │
│ User              │ 1 to Many         │ Notification      │ CASCADE         │
│ User (Reporter)   │ 1 to Many         │ Report (Filed)    │ RESTRICT        │
│ User (Reported)   │ 1 to Many         │ Report (Received) │ RESTRICT        │
│ Property          │ 1 to Many         │ PropertyImage     │ CASCADE         │
│ Property          │ 1 to Many         │ PropertyAmenity   │ CASCADE         │
│ Amenity           │ 1 to Many         │ PropertyAmenity   │ CASCADE         │
│ Property          │ 1 to Many         │ Favourite         │ CASCADE         │
│ Property          │ 1 to Many         │ ViewingRequest    │ RESTRICT        │
│ Property          │ 1 to Many         │ Report            │ RESTRICT        │
└───────────────────┴───────────────────┴───────────────────┴─────────────────┘
```

### 4.1 Detailed Relationship & Referential Integrity Explanations
1. **How Users Relate to Properties:**  
   `Property.ownerId` establishes the 1-to-many relationship between a user and their listings. A user may own multiple properties, but each property belongs to exactly one owner account. Deleting an owner account is blocked (`onDelete: Restrict`) if active properties exist.
2. **How Landlords and Agents Own or Manage Listings:**  
   Both Landlords and Agents manage listings directly through their own accounts (`Property.ownerId = user.id`). Agents do not manage listings created by another user, and no agent-to-landlord delegation table exists in this MVP version.
3. **How Administrators Relate to Listings:**  
   When an administrator reviews a listing, `Property.reviewedById` captures the admin's `User.id`, and `reviewedAt` records the timestamp. Deleting an admin account sets `reviewedById = NULL` (`onDelete: SetNull`), preserving the listing record and the latest review outcome.
4. **How Tenants Save Properties:**  
   A Many-to-Many relationship between `User` (`role === 'TENANT'`) and `Property` is resolved through the `Favourite` join model. The composite unique constraint `@@unique([userId, propertyId])` prevents duplicate saves. Non-tenant roles are blocked at the API authorization layer.
5. **How Tenants Request Property Viewings:**  
   A tenant creates a `ViewingRequest` specifying `propertyId` and `requestedAt`. The record forms a direct foreign key to `User.id` (`tenantId`). Both parent foreign keys enforce `onDelete: Restrict` to preserve tour history.
6. **How Reports Relate to Users and Properties (Referential Integrity):**  
   Every report must target exactly one entity (either a property or a user). Both `Property -> Report` and `User (Reported) -> Report` enforce **`onDelete: Restrict`**. Physical deletion of a reported property or user is blocked while reports reference it.
   - **Soft Deletion & Preservation:** When a fraudulent listing is taken down, it is soft-deleted by setting `status = 'ARCHIVED'` and populating `deletedAt = now()`. When an abusive account is sanctioned, it is preserved by setting `isSuspended = true`.
   - This ensures all historical reports, evidence, and reporter records remain completely intact and auditable for administrative review without creating orphaned database records.

---

## 5. Constraints, Indexes, and Integrity Invariants

### 5.1 Primary Key & Foreign Key Constraints
- All primary keys use `@id @default(uuid())` strings (36-character UUIDv4).
- Foreign keys are formally declared in Prisma with explicit referential integrity rules (`Cascade`, `Restrict`, `SetNull`).

### 5.2 Unique Constraints
- `users.email`: Unique account identity.
- `favourites([userId, propertyId])`: Composite uniqueness preventing duplicate bookmarks.
- `amenities.name`: Master catalog duplicate prevention.
- `refresh_tokens.tokenHash`: Collision prevention for session tokens.
- `password_reset_tokens.tokenHash`: Single-use password token validation.
- `property_amenities([propertyId, amenityId])`: Composite primary key.

### 5.3 Active Viewing Request Duplicate Prevention

#### The Business Rule:
A tenant may hold **at most one active viewing request** for the same property at any time. Active statuses are strictly defined as:
```text
ACTIVE_STATUSES = ['PENDING', 'ACCEPTED']
```
Once a request transitions to an inactive terminal state (`REJECTED`, `CANCELLED`, `COMPLETED`), the tenant is completely free to schedule a new viewing for that property.

#### Database Enforcement (SQLite Partial Unique Index):
Because partial indexes filter on row values, this index is executed as a standalone DDL statement **after** the `viewing_requests` table exists:
```sql
CREATE UNIQUE INDEX IF NOT EXISTS idx_unique_active_viewing_request
ON viewing_requests(tenant_id, property_id)
WHERE status IN ('PENDING', 'ACCEPTED');
```

#### Concurrency and Race Condition Defense:
1. **The Partial Unique Index is the Authoritative Guard:** Interactive Prisma transactions do not lock table rows under SQLite concurrent reads. The partial unique index provides the definitive, atomic engine-level barrier against race conditions.
2. **Application Error Mapping:** When parallel requests race, SQLite rejects the second insert with unique violation code `P2002`. The Express service catches this error and returns HTTP 409 Conflict.

---

### 5.4 One Cover Image Per Property Constraint

#### The Business Rule:
A property must not have more than one image designated as the primary cover photo (`isCover = true`).

#### Database Enforcement (SQLite Partial Unique Index):
Executed as a standalone DDL statement **after** the `property_images` table exists:
```sql
CREATE UNIQUE INDEX IF NOT EXISTS idx_single_cover_image_per_property
ON property_images(property_id)
WHERE is_cover = 1;
```

---

### 5.5 Exclusive Report Target Constraint (SQLite Implementation)

#### The Business Rule:
A report must target **exactly one** entity: either a property or a user, never both and never neither.

#### The SQLite Architecture Constraint:
SQLite **does not support** adding check constraints as standalone statements or using `ALTER TABLE reports ADD CONSTRAINT ... CHECK (...)`. Attempting this syntax throws an operational SQL syntax error.

#### Definitive SQLite Migration Implementation:
In SQLite, table-level `CHECK` constraints must be placed directly **inside the `CREATE TABLE "reports"` statement** when the table is created:

```sql
CREATE TABLE "reports" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "reporter_id" TEXT NOT NULL,
    "property_id" TEXT,
    "reported_user_id" TEXT,
    "reason" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" DATETIME NOT NULL,
    CONSTRAINT "fk_reports_reporter" FOREIGN KEY ("reporter_id") REFERENCES "users" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "fk_reports_property" FOREIGN KEY ("property_id") REFERENCES "properties" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "fk_reports_reported_user" FOREIGN KEY ("reported_user_id") REFERENCES "users" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "chk_report_exclusive_target" CHECK (
        ("property_id" IS NOT NULL AND "reported_user_id" IS NULL) OR
        ("property_id" IS NULL AND "reported_user_id" IS NOT NULL)
    )
);
```

#### Preservation in Future Migrations:
Because SQLite does not support modifying column definitions in place, Prisma uses a table recreation pattern (`_prisma_new_reports` -> copy data -> drop old table -> rename) whenever a schema change alters table structure. When running future custom migrations involving `reports`, developers must ensure that the `chk_report_exclusive_target` constraint is retained inside the temporary table creation DDL.

---

### 5.6 Property Archive Invariant (`status` and `deletedAt`)

#### The Business Rule:
1. If `status = 'ARCHIVED'`, the listing is soft-deleted, and `deletedAt` **must be populated** with a non-null UTC timestamp.
2. If `status != 'ARCHIVED'`, the listing is active/in-progress, and `deletedAt` **must be NULL**.
3. Archived properties must never appear in public search results or feeds.
4. Archived properties must never accept new viewing requests.

#### Definitive SQLite Migration Implementation:
Because SQLite does not support standalone `CHECK` statements or `ALTER TABLE ADD CONSTRAINT`, this constraint must be declared directly **inside the `CREATE TABLE "properties"` statement**:
```sql
CREATE TABLE "properties" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "owner_id" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "property_type" TEXT NOT NULL,
    "rental_period" TEXT NOT NULL DEFAULT 'YEARLY',
    "price" INTEGER NOT NULL,
    "display_address" TEXT NOT NULL,
    "exact_address" TEXT NOT NULL,
    "neighborhood" TEXT NOT NULL,
    "city" TEXT NOT NULL,
    "state" TEXT NOT NULL,
    "approx_latitude" REAL,
    "approx_longitude" REAL,
    "exact_latitude" REAL,
    "exact_longitude" REAL,
    "bedrooms" INTEGER NOT NULL,
    "bathrooms" INTEGER NOT NULL,
    "toilets" INTEGER NOT NULL DEFAULT 1,
    "is_furnished" INTEGER NOT NULL DEFAULT 0,
    "is_serviced" INTEGER NOT NULL DEFAULT 0,
    "status" TEXT NOT NULL DEFAULT 'DRAFT',
    "featured" INTEGER NOT NULL DEFAULT 0,
    "verified" INTEGER NOT NULL DEFAULT 0,
    "reviewed_by_id" TEXT,
    "reviewed_at" DATETIME,
    "rejection_reason" TEXT,
    "pending_changes" TEXT,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" DATETIME NOT NULL,
    "deleted_at" DATETIME,
    CONSTRAINT "fk_properties_owner" FOREIGN KEY ("owner_id") REFERENCES "users" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "fk_properties_reviewed_by" FOREIGN KEY ("reviewed_by_id") REFERENCES "users" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "chk_property_archive_invariant" CHECK (
        ("status" = 'ARCHIVED' AND "deleted_at" IS NOT NULL) OR
        ("status" != 'ARCHIVED' AND "deleted_at" IS NULL)
    )
);
```

---

### 5.7 Query Optimization Indexes & Prisma 5.10.2 / SQLite Validation

```prisma
// Property search & filtering queries:
@@index([ownerId])                          // Landlord inventory dashboard
@@index([status, city, neighborhood])       // Public location-based search
@@index([status, propertyType, price])      // Category & budget range filtering
@@index([status, bedrooms, bathrooms])      // Capacity filtering
@@index([status, createdAt(sort: Desc)])    // "Recently Listed" home feed (verified in Prisma 5.10.2 / SQLite)

// Tenant personal queries:
@@index([userId])                           // Saved homes fast loading (Tenant only)
@@index([tenantId, status])                 // Tenant viewing request history

// Landlord inbound queries:
@@index([propertyId, status])               // Viewing requests on landlord properties

// Moderation & audit queries:
@@index([reviewedById])                     // Administrator review audit logs
@@index([status])                           // Admin moderation pending queue

// System & session queries:
@@index([userId, isRevoked])                // Active session validation
@@index([family])                           // Rapid session family revocation
@@index([expiresAt])                        // Cleanup job scanning
@@index([userId, readAt])                   // Unread notification badge count
```

> **Prisma Compatibility Verification:**  
> The syntax `@@index([status, createdAt(sort: Desc)])` alongside all other model indexes was directly verified by executing `prisma validate` against Prisma 5.10.2 with `provider = "sqlite"`. The schema passed with 0 errors. SQLite and Prisma fully support descending sort index declarations without requiring deprecated preview flags.

---

## 6. User Roles and Permissions (RBAC)

The House Rental authorization model enforces strict role-based access control directly at the Express middleware layer:

| Capability | TENANT | LANDLORD | AGENT | ADMIN |
| :--- | :---: | :---: | :---: | :---: |
| Browse & Search Published Properties | YES (`displayAddress`) | YES (`displayAddress`) | YES (`displayAddress`) | YES (Full) |
| View Exact Property Address & Coordinates | Only if request `ACCEPTED` | Only if `ownerId === user.id` | Only if `ownerId === user.id` | YES |
| Save / Bookmark Properties (Favourites) | **YES** | **NO** | **NO** | **NO** |
| Request Property Viewing | YES (Max 1 active) | NO | NO | NO |
| Manage / Cancel Own Viewing Request | YES | NO | NO | YES |
| Create Property Listing | NO | YES (Enters `PENDING_REVIEW`)| YES (Enters `PENDING_REVIEW`)| YES (Direct `PUBLISHED` creation path)|
| Edit / Archive Own Property Listings | NO | YES (`ownerId === user.id`)| YES (`ownerId === user.id`)| YES |
| Edit Another User's Property Listings | NO | NO | NO | YES |
| Manage Inbound Viewing Requests | NO | YES (`ownerId === user.id`)| YES (`ownerId === user.id`)| YES |
| Review / Approve / Reject Listings | NO | NO | NO | YES |
| Suspend User / Resolve Reports | NO | NO | NO | YES |
| View System & Security Audit Logs | NO | NO | NO | YES |

### Key Role-Based Permissions Clarifications:
1. **Favourites Exclusivity for Tenants:** Saving properties is restricted strictly to prospective tenants (`TENANT`). Landlords, agents, and administrators cannot bookmark listings. This maintains a clean boundary between consumer features and management tools.
2. **Owner-Centric Agent Operations:** Agents manage listings where `property.ownerId === agent.id`. Agents cannot manage listings owned by other accounts.
3. **Admin Direct Creation Path:** Administrators can create listings directly in `status = "PUBLISHED"`, recording reviewer info (`reviewedById = admin.id`, `reviewedAt = now()`, `rejectionReason = null`). This is a **direct insertion path**, not an extra lifecycle transition.

---

## 7. Property Status Definitions & Moderation Lifecycle

The property lifecycle is a formal, closed state machine strictly reconciling content moderation and operational availability.

> **Authoritative Specification Notice:**  
> The transition matrix in **Section 7.2 is the authoritative source** of permitted lifecycle transitions. Exactly **17 transitions** are defined across the 7 statuses. No other transitions are permitted. `ARCHIVED` is a strict terminal state.

### 7.1 Lifecycle State Transition Diagram

The diagram below represents every one of the 17 permitted transitions with unique, non-duplicated numbering corresponding exactly to the authoritative matrix in Section 7.2:

```text
┌─────────────────────────────────────────────────────────────────────────────────┐
│ 1. CREATION & MODERATION PHASE                                                  │
└─────────────────────────────────────────────────────────────────────────────────┘

                     ┌───────────────────────┐
                     │         DRAFT         │◄────────────────────────┐
                     └───────────┬───────────┘                         │
                                 │                                     │ (5: Owner Withdraws
                                 │ (1: Owner Submits)                  │     Submission)
                                 ▼                                     │
                     ┌───────────────────────┐                         │
        ┌───────────>│    PENDING_REVIEW     ├─────────────────────────┘
        │            └─────┬───────────┬─────┘
        │                  │           │
        │   (Admin Approves│           │ (4: Admin Rejects)
        │       Listing: 3)│           │
        │                  ▼           ▼
        │            ┌───────────┐   ┌───────────┐
        │            │ PUBLISHED │   │ REJECTED  │
        │            └─────┬─────┘   └─────┬─────┘
        │                  │               │
        │                  │ (9: Admin     │ (16: Owner Corrects
        │                  │     Revokes)  │      & Resubmits)
        │                  └──────────────>┤
        │                                  │
        └──────────────────────────────────┘

┌─────────────────────────────────────────────────────────────────────────────────┐
│ 2. MARKETPLACE & OCCUPANCY PHASE                                                │
└─────────────────────────────────────────────────────────────────────────────────┘

     ┌───────────┐
     │ PUBLISHED │◄──────────(11: Owner Re-lists [pendingChanges IS NULL])──────────┐
     └───┬───┬───┘                                                                  │
         │   │                                                                      │
         │   │ (7: Tenant Rents)                                                    │
         │   ▼                                                                      │
         │ ┌─────────┐                                                              │
         │ │ RENTED  ├──────────(12: Post-Tenancy Maintenance)─────────┐            │
         │ └────┬────┘                                                 │            │
         │      │                                                      ▼            │
         │      │                                                ┌───────────┐      │
         │      │ (8: Owner Deactivates)                         │UNAVAILABLE│      │
         │      └───────────────────────────────────────────────>└─────┬─────┘      │
         │                                                             │            │
         └─────────────────────────────────────────────────────────────┴────────────┘
                                           │
                                           │ (14: Owner Reactivates [pendingChanges IS NULL])
                                           └───────────────────────────> (to PUBLISHED)

┌─────────────────────────────────────────────────────────────────────────────────┐
│ 3. TERMINAL RETIREMENT PHASE (ARCHIVED: deletedAt != NULL)                      │
└─────────────────────────────────────────────────────────────────────────────────┘

     (2)  DRAFT          ──(Owner Discards Unsubmitted Draft)──────────────> ┌──────────┐
     (6)  PENDING_REVIEW ──(Owner Cancels / Admin Archives Fraud)──────────> │          │
     (10) PUBLISHED      ──(Owner Retires / Archives Live Listing)─────────> │          │
     (13) RENTED         ──(Owner Retires Rented Listing)──────────────────> │ ARCHIVED │
     (15) UNAVAILABLE    ──(Owner Retires Inactive Listing)────────────────> │          │
     (17) REJECTED       ──(Owner Abandons / Admin Archives Denied Listing)─> │ (Terminal│
                                                                             │  State)  │
                                                                             └──────────┘
```

---

### 7.2 Fully Reconciled State Transition Matrix

The table below exhaustively details the **17 permitted transitions**. Every row corresponds directly to a numbered transition in Section 7.1.

| # | Current Status | Allowed Target Status | Triggered By | Business Justification & Operational Rules |
| :-: | :--- | :--- | :--- | :--- |
| **1** | **`DRAFT`** | `PENDING_REVIEW` | Owner | Landlord/Agent finishes editing and submits listing for mandatory admin approval. |
| **2** | **`DRAFT`** | `ARCHIVED` | Owner / Admin | Owner discards unfinished draft before submission. `deletedAt` is populated. |
| **3** | **`PENDING_REVIEW`** | `PUBLISHED` | Admin | Listing complies with platform rules. Approved and made discoverable in public search. |
| **4** | **`PENDING_REVIEW`** | `REJECTED` | Admin | Listing violates platform standards. Feedback recorded in `rejectionReason`. Points to `REJECTED`. |
| **5** | **`PENDING_REVIEW`** | `DRAFT` | Owner | Owner withdraws listing from review queue to make major edits prior to evaluation. Points to `DRAFT`. |
| **6** | **`PENDING_REVIEW`** | `ARCHIVED` | Owner / Admin | Owner cancels submission or admin archives fraudulent listing. `deletedAt` populated. |
| **7** | **`PUBLISHED`** | `RENTED` | Owner | Tenant lease concluded. Listing removed from search feeds and tours disabled. In-flight `pendingChanges` remain frozen. |
| **8** | **`PUBLISHED`** | `UNAVAILABLE` | Owner | Owner temporarily takes property off market (renovations, holidays, personal use). In-flight `pendingChanges` remain frozen. |
| **9** | **`PUBLISHED`** | `REJECTED` | Admin | Post-publication revocation (e.g. tenant report verified or fraud detected). **Safely clears in-flight `pendingChanges = NULL`** with explanation in `rejectionReason`. Points to `REJECTED`. |
| **10**| **`PUBLISHED`** | `ARCHIVED` | Owner / Admin | Owner permanently deletes listing. **Clears `pendingChanges = NULL`** and populates `deletedAt`. |
| **11**| **`RENTED`** | `PUBLISHED` | Owner | Tenancy concluded. **Permitted only when `pendingChanges IS NULL`**. If unapproved edits exist, re-listing is blocked until edits are approved, rejected, or withdrawn. |
| **12**| **`RENTED`** | `UNAVAILABLE` | Owner | Tenancy concluded, but property requires repairs or inspection prior to re-listing. |
| **13**| **`RENTED`** | `ARCHIVED` | Owner / Admin | Property sold or permanently retired. **Clears `pendingChanges = NULL`** and populates `deletedAt`. |
| **14**| **`UNAVAILABLE`** | `PUBLISHED` | Owner | Maintenance/pause concluded. **Permitted only when `pendingChanges IS NULL`**. If unapproved edits exist, re-listing is blocked until edits are approved, rejected, or withdrawn. |
| **15**| **`UNAVAILABLE`** | `ARCHIVED` | Owner / Admin | Owner decides not to re-list. Listing retired. **Clears `pendingChanges = NULL`** and populates `deletedAt`. |
| **16**| **`REJECTED`** | `PENDING_REVIEW` | Owner | Owner resolves issues specified in `rejectionReason` and resubmits for admin review. |
| **17**| **`REJECTED`** | `ARCHIVED` | Owner / Admin | Owner abandons listing or admin archives fraudulent listing. `deletedAt` populated. |
| — | **`ARCHIVED`** | *None (Terminal)* | N/A | **Strict terminal state.** Soft-deleted compliance record. Never transitions out. |

---

### 7.3 Moderation Integrity on Listing Edits (`Property.pendingChanges`)

#### Protected Public-Facing Attributes:
Edits to any of the following fields require mandatory administrative review before becoming publicly visible:
1. `title`
2. `description`
3. `price`
4. `rentalPeriod`
5. `propertyType`
6. `displayAddress`
7. `exactAddress`
8. `neighborhood`
9. `city`
10. `state`
11. `approxLatitude`
12. `approxLongitude`
13. `exactLatitude`
14. `exactLongitude`
15. `bedrooms`
16. `bathrooms`
17. `toilets`
18. `isFurnished`
19. `isServiced`
20. Property gallery images (`PropertyImage`)
21. Assigned amenities (`PropertyAmenity`)

#### Staged Payload Structure & Schema Validation:
Proposed edits are structured as a versioned JSON payload:
```typescript
export interface PendingListingEditPayload {
  schemaVersion: 1;                     // Enforces explicit schema evolution
  submissionId: string;                  // Unique UUIDv4 identifier for the edit submission
  submittedAt: string;                   // ISO 8601 UTC timestamp
  data: {
    title: string;
    description: string;
    propertyType: 'APARTMENT' | 'HOUSE' | 'DUPLEX' | 'TERRACE' | 'STUDIO' | 'PENTHOUSE' | 'COMMERCIAL';
    rentalPeriod: 'YEARLY' | 'MONTHLY';
    price: number;
    displayAddress: string;
    exactAddress: string;
    neighborhood: string;
    city: string;
    state: string;
    approxLatitude?: number | null;
    approxLongitude?: number | null;
    exactLatitude?: number | null;
    exactLongitude?: number | null;
    bedrooms: number;
    bathrooms: number;
    toilets: number;
    isFurnished: boolean;
    isServiced: boolean;
    images: Array<{
      imageUrl: string;
      displayOrder: number;
      isCover: boolean;
    }>;
    amenityIds: string[];
  };
}
```

The payload is strictly validated at the API boundary using Zod (`.strict()` rejects unknown fields, with coordinate-pair enforcement and image-object strictness):
```typescript
export const pendingListingEditPayloadSchema = z.object({
  schemaVersion: z.literal(1),
  submissionId: z.string().uuid(),
  submittedAt: z.string().datetime(),
  data: z.object({
    title: z.string().min(10).max(120),
    description: z.string().min(20).max(5000),
    propertyType: z.enum(['APARTMENT', 'HOUSE', 'DUPLEX', 'TERRACE', 'STUDIO', 'PENTHOUSE', 'COMMERCIAL']),
    rentalPeriod: z.enum(['YEARLY', 'MONTHLY']),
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
    images: z.array(
      z.object({
        imageUrl: z.string().url().startsWith('https://'),
        displayOrder: z.number().int().min(0),
        isCover: z.boolean(),
      }).strict() // Nested strict validation on every image object
    ).min(1).max(25).refine(
      imgs => imgs.filter(img => img.isCover).length === 1,
      { message: "Exactly one image must be designated as cover photo." }
    ),
    amenityIds: z.array(z.string().uuid()).max(30).refine(
      ids => new Set(ids).size === ids.length,
      { message: "Duplicate amenity IDs are not permitted." }
    ),
  })
  .strict()
  .refine(
    d => (d.approxLatitude != null && d.approxLongitude != null) ||
         (d.approxLatitude == null && d.approxLongitude == null),
    { message: "approxLatitude and approxLongitude must both be provided or both be null/omitted." }
  )
  .refine(
    d => (d.exactLatitude != null && d.exactLongitude != null) ||
         (d.exactLatitude == null && d.exactLongitude == null),
    { message: "exactLatitude and exactLongitude must both be provided or both be null/omitted." }
  ),
}).strict();
```

---

### 7.4 The Complete Pending-Edit Decision Lifecycle & Concurrency Implementation

The lifecycle of an in-flight pending edit submission supports **four core operations**: submission, owner withdrawal, administrator approval, and administrator rejection.

```text
                               ┌────────────────────────────────┐
                               │ Listing in PUBLISHED, RENTED,  │
                               │     or UNAVAILABLE Status      │
                               └───────────────┬────────────────┘
                                               │
                                               │ 1. Owner Submits Edits
                                               │ (Atomic CAS: pendingChanges IS NULL)
                                               ▼
                               ┌────────────────────────────────┐
                               │  Property.pendingChanges != NULL│
                               │  (Staged JSON, Status unchanged)│
                               └───────┬───────────────┬────────┘
                                       │               │
                 ┌─────────────────────┼───────────────┴─────────────────────┐
                 │                     │                                     │
                 ▼                     ▼                                     ▼
      ┌─────────────────────┐┌────────────────────────┐┌─────────────────────────────────────┐
      │  A. OWNER WITHDRAWS ││ B. ADMIN APPROVES      ││ C. ADMIN REJECTS                   │
      ├─────────────────────┤├────────────────────────┤├─────────────────────────────────────┤
      │• Landlord/Agent only││• Admin role only       ││• Admin role only                    │
      │• Atomic CAS clear   ││• Atomic CAS update     ││• Rejection reason required          │
      │• Validates with Zod ││• Re-validate with Zod  ││• Validates with Zod                 │
      │• Live data intact   ││• Apply all 21 fields   ││• Live data intact                   │
      │• pendingChanges=NULL││• Sync images/amenities ││• Record latest moderation decision  │
      │• Notify Owner       ││• pendingChanges=NULL   ││• pendingChanges=NULL                │
      │• Status UNCHANGED   ││• Notify Owner          ││• Notify Owner with reason           │
      │                     ││• Status UNCHANGED      ││• Status UNCHANGED                   │
      └─────────────────────┘└────────────────────────┘└─────────────────────────────────────┘
```

#### Explicit Authorization Boundaries:
- **Express Route Layer:** Protected endpoints are guarded by `requireAuth` and role middleware:
  - `POST /api/properties/:id/pending-edits` and `POST /api/properties/:id/pending-edits/withdraw` require `requireRole('LANDLORD', 'AGENT')`.
  - `POST /api/properties/:id/pending-edits/approve` and `POST /api/properties/:id/pending-edits/reject` require `requireRole('ADMIN')`.
- **Service Layer (Defense-in-Depth):** Functions explicitly verify the user object derived from the verified JWT (`authUser`), never trusting client-supplied IDs.

---

#### 1. Operation 1: Owner Submits Pending Edits (`submitPendingPropertyEdits`)
- **Explicit Authorization:** User must have role `LANDLORD` or `AGENT`. Client-supplied owner IDs are ignored; ownership is derived from `authUser.id`.
- **Payload Generation:** Generates a unique `submissionId` (UUIDv4) and structures the payload with `schemaVersion: 1` and `submittedAt = now()`.
- **Pre-Condition Validation:** Payload is strictly validated with `pendingListingEditPayloadSchema`.
- **Definitive Concurrency Guard (Atomic Conditional CAS Update):**  
  The database conditional update (`updateMany`) serves as the definitive engine-level atomic concurrency barrier:
  ```sql
  UPDATE properties 
  SET pending_changes = :serializedJson 
  WHERE id = :propertyId 
    AND owner_id = :ownerId 
    AND status IN ('PUBLISHED', 'RENTED', 'UNAVAILABLE') 
    AND pending_changes IS NULL;
  ```
- **Preservation & Status Invariant:** The existing approved listing content, images, and amenities remain completely unaltered. The property's lifecycle status (`PUBLISHED`, `RENTED`, or `UNAVAILABLE`) **does not change**.
- **Conflict Handling:** If `result.count === 0`, the API returns **HTTP 409 Conflict**: another submission is already pending, the user does not own the listing, or the status is not eligible.

```typescript
export async function submitPendingPropertyEdits(
  propertyId: string, 
  authUser: AuthUser, 
  rawProposedData: unknown
) {
  // 1. Explicit Service-Level Role Authorization Check
  if (!['LANDLORD', 'AGENT'].includes(authUser.role)) {
    throw new ForbiddenError('Only landlords and agents can submit edits for listings.');
  }

  // 2. Structure the versioned payload candidate
  const candidatePayload = {
    schemaVersion: 1,
    submissionId: randomUUID(),
    submittedAt: new Date().toISOString(),
    data: rawProposedData,
  };

  // 3. Strictly validate input against Zod schema before hitting the database
  const validatedPayload = pendingListingEditPayloadSchema.parse(candidatePayload);
  const serializedJson = JSON.stringify(validatedPayload);

  // 4. Definitive Engine-Level Concurrency Guard: Atomic CAS update
  const result = await prisma.property.updateMany({
    where: {
      id: propertyId,
      ownerId: authUser.id, // Strictly scoped to verified authenticated user
      status: { in: ['PUBLISHED', 'RENTED', 'UNAVAILABLE'] },
      pendingChanges: null, // Atomic guard: update succeeds ONLY if pendingChanges is strictly NULL
    },
    data: {
      pendingChanges: serializedJson,
    },
  });

  if (result.count === 0) {
    throw new ConflictError(
      'Cannot submit edits: another edit submission is already pending administrator review, you do not own this listing, or the property status is not eligible for edits.'
    );
  }

  return {
    success: true,
    submissionId: validatedPayload.submissionId,
    submittedAt: validatedPayload.submittedAt,
  };
}
```

---

#### 2. Operation A: Owner Withdraws Pending Edits (`withdrawPendingEdits`)
- **Explicit Authorization:** User must have role `LANDLORD` or `AGENT`. Ownership is verified against `authUser.id`.
- **Submission ID Verification:** Takes `expectedSubmissionId` to guarantee that a withdrawal action does not inadvertently clear a newer or replaced submission.
- **Zero-Trust Validation:** Reads and parses the stored JSON, validating it with `pendingListingEditPayloadSchema` to verify that `parsed.submissionId === expectedSubmissionId`.
- **Strengthened Atomic CAS Execution:** Updates `pendingChanges = null` requiring:
  - `id: propertyId`
  - `ownerId: authUser.id`
  - `status: { in: ['PUBLISHED', 'RENTED', 'UNAVAILABLE'] }`
  - `pendingChanges: rawJson` (matching the exact stored JSON string).
- **Transactional Atomicity:** The database update and the owner notification are executed in a single `prisma.$transaction`.
- **Status & Content Invariant:** The listing status remains unchanged (`PUBLISHED`, `RENTED`, or `UNAVAILABLE`). Live content, gallery photos, and amenities are untouched.

```typescript
export async function withdrawPendingEdits(
  propertyId: string, 
  authUser: AuthUser, 
  expectedSubmissionId: string
) {
  // 1. Explicit Service-Level Role Authorization Check
  if (!['LANDLORD', 'AGENT'].includes(authUser.role)) {
    throw new ForbiddenError('Only landlords and agents can withdraw listing edits.');
  }

  return await prisma.$transaction(async (tx) => {
    // 2. Fetch current listing state
    const property = await tx.property.findUnique({
      where: { id: propertyId },
      select: { id: true, ownerId: true, status: true, pendingChanges: true },
    });

    if (!property || property.ownerId !== authUser.id) {
      throw new ForbiddenError('You do not own this property listing.');
    }

    if (!property.pendingChanges) {
      throw new ConflictError('No pending edit submission found to withdraw.');
    }

    // 3. Parse and validate stored JSON with Zod (Zero Trust)
    const rawJson = property.pendingChanges;
    let parsedPayload: PendingListingEditPayload;
    try {
      parsedPayload = pendingListingEditPayloadSchema.parse(JSON.parse(rawJson));
    } catch {
      throw new BadRequestError('Corrupted or invalid pending changes payload.');
    }

    if (parsedPayload.submissionId !== expectedSubmissionId) {
      throw new ConflictError(
        'The pending edit submission has already been updated, replaced, or withdrawn.'
      );
    }

    // 4. Strengthened Atomic Compare-And-Set (CAS) update with eligible status & exact JSON match
    const updateResult = await tx.property.updateMany({
      where: {
        id: propertyId,
        ownerId: authUser.id,
        status: { in: ['PUBLISHED', 'RENTED', 'UNAVAILABLE'] }, // Explicit eligible status guard
        pendingChanges: rawJson, // Exact string match guarantees CAS safety
      },
      data: {
        pendingChanges: null,
      },
    });

    if (updateResult.count === 0) {
      throw new ConflictError(
        'Concurrency conflict: The pending edit was concurrently modified, approved, or withdrawn.'
      );
    }

    // 5. Create confirmation notification inside the same transaction
    await tx.notification.create({
      data: {
        userId: authUser.id,
        type: 'SYSTEM',
        title: 'Edit Submission Withdrawn',
        message: 'Your pending listing edit submission has been successfully withdrawn.',
        data: JSON.stringify({ propertyId, submissionId: expectedSubmissionId }),
      },
    });

    return { success: true };
  });
}
```

---

#### 3. Operation B: Administrator Approves Pending Edits (`approvePropertyEdits`)
- **Explicit Authorization:** Administrator role only (`authUser.role === 'ADMIN'`).
- **Zero-Trust Validation:** Re-parses and validates the stored JSON payload against `pendingListingEditPayloadSchema` before application (never trusting stored JSON blindly).
- **Submission ID Verification:** Confirms `parsedPayload.submissionId === expectedSubmissionId`.
- **Comprehensive Attribute Application:** Updates all 21 protected attributes, synchronizes `PropertyImage` gallery rows, and synchronizes `PropertyAmenity` join rows in a single ACID transaction.
- **Atomic CAS Concurrency Guard:** Verifies `pendingChanges: rawJson` and eligible status (`PUBLISHED`, `RENTED`, `UNAVAILABLE`), guaranteeing that concurrent withdrawals or rejections abort the transaction.
- **Status Invariant:** The listing status (`PUBLISHED`, `RENTED`, or `UNAVAILABLE`) **does not change** simply because an edit is approved.
- **Rollback Guarantee:** If any statement fails, the entire transaction rolls back; the existing approved listing remains intact and `pendingChanges` is not cleared or partially applied.
- **Notification:** A `LISTING_APPROVED` notification is dispatched to the owner.

```typescript
export async function approvePropertyEdits(
  propertyId: string, 
  authUser: AuthUser, 
  expectedSubmissionId: string
) {
  // 1. Explicit Service-Level Role Authorization Check
  if (authUser.role !== 'ADMIN') {
    throw new ForbiddenError('Administrator authorization required to approve listing edits.');
  }

  return await prisma.$transaction(async (tx) => {
    // 2. Fetch current listing state
    const property = await tx.property.findUnique({
      where: { id: propertyId },
      select: { id: true, ownerId: true, status: true, pendingChanges: true },
    });

    if (!property || !property.pendingChanges) {
      throw new ConflictError('No pending edit submission found for this property.');
    }

    if (!['PUBLISHED', 'RENTED', 'UNAVAILABLE'].includes(property.status)) {
      throw new ConflictError(`Cannot approve edits while listing is in ${property.status} status.`);
    }

    // 3. Re-parse and strictly re-validate stored JSON (Zero Trust)
    const rawJson = property.pendingChanges;
    let parsedPayload: PendingListingEditPayload;
    try {
      parsedPayload = pendingListingEditPayloadSchema.parse(JSON.parse(rawJson));
    } catch {
      throw new BadRequestError('Corrupted or invalid pending changes payload.');
    }

    if (parsedPayload.submissionId !== expectedSubmissionId) {
      throw new ConflictError('The pending edit submission has been replaced, updated, or withdrawn.');
    }

    const { data } = parsedPayload;

    // 4. Atomic Compare-And-Set (CAS) update covering ALL 21 protected attributes
    const updateResult = await tx.property.updateMany({
      where: {
        id: propertyId,
        status: { in: ['PUBLISHED', 'RENTED', 'UNAVAILABLE'] },
        pendingChanges: rawJson, // Exact string match ensures no concurrent withdrawal/rejection occurred
      },
      data: {
        title: data.title,
        description: data.description,
        price: data.price,
        rentalPeriod: data.rentalPeriod,
        propertyType: data.propertyType,
        displayAddress: data.displayAddress,
        exactAddress: data.exactAddress,
        neighborhood: data.neighborhood,
        city: data.city,
        state: data.state,
        approxLatitude: data.approxLatitude ?? null,
        approxLongitude: data.approxLongitude ?? null,
        exactLatitude: data.exactLatitude ?? null,
        exactLongitude: data.exactLongitude ?? null,
        bedrooms: data.bedrooms,
        bathrooms: data.bathrooms,
        toilets: data.toilets,
        isFurnished: data.isFurnished,
        isServiced: data.isServiced,
        reviewedById: authUser.id,
        reviewedAt: new Date(),
        rejectionReason: null,
        pendingChanges: null, // Cleared only upon successful application
      },
    });

    if (updateResult.count === 0) {
      throw new ConflictError(
        'Concurrency conflict: The pending edit was withdrawn, modified, or property status changed during review.'
      );
    }

    // 5. Atomically synchronize PropertyImage gallery records
    await tx.propertyImage.deleteMany({ where: { propertyId } });
    await tx.propertyImage.createMany({
      data: data.images.map((img) => ({
        propertyId,
        imageUrl: img.imageUrl,
        displayOrder: img.displayOrder,
        isCover: img.isCover,
      })),
    });

    // 6. Atomically synchronize PropertyAmenity join records
    await tx.propertyAmenity.deleteMany({ where: { propertyId } });
    if (data.amenityIds.length > 0) {
      await tx.propertyAmenity.createMany({
        data: data.amenityIds.map((amenityId) => ({ propertyId, amenityId })),
      });
    }

    // 7. Notify the owner of approval
    await tx.notification.create({
      data: {
        userId: property.ownerId,
        type: 'LISTING_APPROVED',
        title: 'Listing Edits Approved',
        message: 'Your proposed changes have been reviewed, approved, and updated on your listing.',
        data: JSON.stringify({ propertyId }),
      },
    });

    return { success: true };
  });
}
```

---

#### 4. Operation C: Administrator Rejects Pending Edits (`rejectPropertyEdits`)
- **Explicit Authorization:** Administrator role only (`authUser.role === 'ADMIN'`).
- **Rejection Reason Required:** Admin must provide a valid `rejectionReason`.
- **Zero-Trust Validation:** Re-parses and validates the stored JSON payload with `pendingListingEditPayloadSchema` (runtime Zod validation, never a raw type assertion).
- **Submission ID Verification:** Confirms `parsedPayload.submissionId === expectedSubmissionId`.
- **Atomic CAS Clearance:** Clears `pendingChanges = null`, records `reviewedById`, `reviewedAt`, and `rejectionReason` matching `pendingChanges: rawJson` and eligible status.
- **Content Preservation:** Existing approved property content, images, and amenities remain completely unaltered.
- **Status Invariant:** The listing status (`PUBLISHED`, `RENTED`, or `UNAVAILABLE`) **does not change**.
- **Notification:** A `LISTING_REJECTED` notification containing the rejection reason is dispatched to the owner inside the transaction.

```typescript
export async function rejectPropertyEdits(
  propertyId: string, 
  authUser: AuthUser, 
  expectedSubmissionId: string,
  rejectionReason: string
) {
  // 1. Explicit Service-Level Role Authorization Check
  if (authUser.role !== 'ADMIN') {
    throw new ForbiddenError('Administrator authorization required to reject listing edits.');
  }

  if (!rejectionReason || rejectionReason.trim().length < 5) {
    throw new BadRequestError('A valid rejection reason must be provided (minimum 5 characters).');
  }

  return await prisma.$transaction(async (tx) => {
    // 2. Fetch current listing state
    const property = await tx.property.findUnique({
      where: { id: propertyId },
      select: { id: true, ownerId: true, status: true, pendingChanges: true },
    });

    if (!property || !property.pendingChanges) {
      throw new ConflictError('No pending edit submission found for this property.');
    }

    // 3. Parse and runtime validate stored JSON with Zod (Zero Trust)
    const rawJson = property.pendingChanges;
    let parsedPayload: PendingListingEditPayload;
    try {
      parsedPayload = pendingListingEditPayloadSchema.parse(JSON.parse(rawJson));
    } catch {
      throw new BadRequestError('Corrupted or invalid pending changes payload.');
    }

    if (parsedPayload.submissionId !== expectedSubmissionId) {
      throw new ConflictError('The pending edit submission has been updated, replaced, or withdrawn.');
    }

    // 4. Atomic Compare-And-Set (CAS) update: clear pending changes & record moderation feedback
    const updateResult = await tx.property.updateMany({
      where: {
        id: propertyId,
        status: { in: ['PUBLISHED', 'RENTED', 'UNAVAILABLE'] },
        pendingChanges: rawJson, // Exact string match guarantees CAS safety
      },
      data: {
        pendingChanges: null, // Cleared only upon successful CAS match
        reviewedById: authUser.id,
        reviewedAt: new Date(),
        rejectionReason: rejectionReason.trim(),
      },
    });

    if (updateResult.count === 0) {
      throw new ConflictError(
        'Concurrency conflict: The pending edit was concurrently modified, approved, or withdrawn.'
      );
    }

    // 5. Create rejection notification with feedback inside the same transaction
    await tx.notification.create({
      data: {
        userId: property.ownerId,
        type: 'LISTING_REJECTED',
        title: 'Listing Edits Rejected',
        message: `Your proposed edits were not approved. Reason: ${rejectionReason.trim()}`,
        data: JSON.stringify({ propertyId, rejectionReason: rejectionReason.trim() }),
      },
    });

    return { success: true };
  });
}
```

---

### 7.5 Moderation Audit Scope (Latest Decision Only)
In strict alignment with the PRD MVP requirements:
- The fields `reviewedById`, `reviewedAt`, and `rejectionReason` on the `Property` model represent the **latest moderation decision only**.
- When an owner corrects a rejected listing and resubmits it (`REJECTED -> PENDING_REVIEW`), the prior `rejectionReason` remains as context until an administrator acts. Upon subsequent review (approval or another rejection), the fields are overwritten with the new reviewer ID, timestamp, and updated feedback.
- To maintain MVP simplicity and avoid unbounded data growth, a historical append-only moderation log table is **not** introduced.

### 7.6 Distinction: Listing Approval vs. Property Ownership Verification
- **Listing Approval (`status = "PUBLISHED"`):** Mandatory platform content moderation. Verifies that the listing text, pricing, and images comply with platform standards. **Required for public search visibility.**
- **Property Ownership Verification (`verified = true`):** Operational due-diligence (checking Certificate of Occupancy, Governor's consent, or on-site physical inspection). Grants a green *"Verified"* trust badge. **A listing may be published without being verified.**

---

## 8. Viewing Request Status Definitions

```text
             ┌───────────┐
             │  PENDING  │ (Active)
             └─────┬─────┘
                   │
         ┌─────────┴─────────┐
         │ (Landlord Accept) │ (Landlord Reject)
         ▼                   ▼
   ┌───────────┐       ┌───────────┐
   │ ACCEPTED  │       │ REJECTED  │ (Inactive)
   └─────┬─────┘       └───────────┘
         │
         ├──────────────────┐
         │ (Tenant Cancel)  │ (Tour Complete)
         ▼                  ▼
   ┌───────────┐      ┌───────────┐
   │ CANCELLED │      │ COMPLETED │ (Inactive)
   └───────────┘      └───────────┘
     (Inactive)
```

| Status Code | Classification | Set By | Description |
| :--- | :---: | :--- | :--- |
| **`PENDING`** | **ACTIVE** | Tenant | Request submitted; awaiting landlord/agent confirmation. Blocks duplicate active requests. |
| **`ACCEPTED`** | **ACTIVE** | Landlord / Agent | Host confirmed appointment. Discloses `exactAddress` and coordinates to this specific tenant. Blocks duplicate active requests. |
| **`REJECTED`** | **INACTIVE** | Landlord / Agent | Host declined the appointment. Frees tenant to request again. |
| **`CANCELLED`**| **INACTIVE** | Tenant | Tenant cancelled appointment prior to tour. Frees tenant to request again. |
| **`COMPLETED`**| **INACTIVE** | Landlord / Agent | Physical inspection tour took place. Record concluded. Frees tenant to request again. |

---

## 9. Security, Privacy, and Data Isolation

### 9.1 Multi-Tenant Exact Address & Coordinate Authorization
To prevent tenant harassment, unscheduled walk-ins, and data harvesting, specific addresses and coordinates are protected behind strict multi-tenant authorization rules:

1. **Public vs. Protected Data Separation:**
   - Public fields: `displayAddress`, `approxLatitude`, `approxLongitude`, `neighborhood`, `city`, `state`.
   - Protected fields: `exactAddress`, `exactLatitude`, `exactLongitude`.
2. **Access Rules (Strict Isolation):**
   - **Administrator:** Full access across all properties (`requestingUser.role === 'ADMIN'`).
   - **Listing Owner:** Full access to their own listing strictly if role is `LANDLORD` or `AGENT` and `property.ownerId === requestingUser.id`.
   - **Prospective Tenant:** Disclosed **only if** the currently authenticated tenant holds a confirmed viewing appointment (`status = 'ACCEPTED'`) for that **exact property**.
   - **Crucial Multi-Tenant Isolation:** An accepted viewing request belonging to *Tenant A* must **never** disclose the exact address to *Tenant B*. Furthermore, an accepted viewing on *Property X* must **never** disclose the exact address of *Property Y*.

#### Authorization Implementation:
```typescript
export async function canAccessExactPropertyDetails(
  property: Property,
  requestingUser?: AuthUser
): Promise<boolean> {
  if (!requestingUser) return false;

  // 1. Administrators retain full operational oversight across all properties
  if (requestingUser.role === 'ADMIN') {
    return true;
  }

  // 2. Listing Owner has full access strictly if role is LANDLORD or AGENT and owns the listing
  if (
    ['LANDLORD', 'AGENT'].includes(requestingUser.role) &&
    property.ownerId === requestingUser.id
  ) {
    return true;
  }

  // 3. Authenticated Tenant must have an ACCEPTED request for THIS specific property
  if (requestingUser.role === 'TENANT') {
    const confirmedViewing = await prisma.viewingRequest.findFirst({
      where: {
        propertyId: property.id,
        tenantId: requestingUser.id,
        status: 'ACCEPTED',
      },
      select: { id: true },
    });

    return !!confirmedViewing;
  }

  return false;
}
```

---

### 9.2 Prevention of Insecure Direct Object References (IDOR)
1. **Discard Client-Supplied Owner IDs:** Creation endpoints (`POST /api/properties`) automatically assign `ownerId = req.user.id`. Any `ownerId` sent in the request body is discarded.
2. **Pre-Mutation Ownership Verification:** Every update or delete operation enforces an explicit database check:
   ```typescript
   const property = await prisma.property.findUnique({ where: { id: propertyId } });
   if (!property) throw new NotFoundError('Property not found');
   if (property.ownerId !== req.user.id && req.user.role !== 'ADMIN') {
     throw new ForbiddenError('Unauthorized: You do not own this listing');
   }
   ```
3. **Strict Relational Query Scoping:**
   - Saved homes: Queries enforce `where: { userId: req.user.id }` strictly for authenticated `TENANT` users.
   - Tenant viewing history: Queries enforce `where: { tenantId: req.user.id }`.
   - Landlord inbound requests: Queries filter through listing ownership: `where: { property: { ownerId: req.user.id } }`.

### 9.3 Cryptographic Token Protection & Session Rotation
1. **SHA-256 Digest Storage:** Bearer refresh tokens and password reset tokens are hashed with SHA-256 before storage. Leaked database backups cannot be leveraged to forge valid session tokens.
2. **Token Reuse Detection:** Refresh tokens share a `family` identifier. Presenting an already-revoked refresh token triggers immediate deletion of all tokens matching `family`, invalidating the compromised session across all devices.

---

## 10. Proposed Prisma Model Structure

Below is the complete proposed `schema.prisma` architecture. It is fully valid for Prisma 5.10.2 with SQLite (using `String` for categorical fields without native `enum` blocks), and maps to clean `snake_case` database tables.

```prisma
// ==============================================================================
// House Rental — Proposed Prisma Schema (SQLite & Prisma 5.10.2 Compatible)
// ==============================================================================

datasource db {
  provider = "sqlite"
  url      = env("DATABASE_URL")
}

generator client {
  provider = "prisma-client-js"
}

// ------------------------------------------------------------------------------
// MODELS (Exactly 11 Core Entities)
// ------------------------------------------------------------------------------

model User {
  id           String   @id @default(uuid())
  email        String   @unique
  passwordHash String   @map("password_hash")
  name         String
  phone        String?
  role         String   @default("TENANT") // "TENANT", "LANDLORD", "AGENT", "ADMIN"
  avatarUrl    String?  @map("avatar_url")
  isSuspended  Boolean  @default(false) @map("is_suspended")
  createdAt    DateTime @default(now()) @map("created_at")
  updatedAt    DateTime @updatedAt @map("updated_at")

  // Relations
  propertiesCreated   Property[]           @relation("OwnerProperties")
  propertiesReviewed  Property[]           @relation("AdminReviewedProperties")
  viewingRequests     ViewingRequest[]     @relation("TenantViewingRequests")
  favourites          Favourite[]          @relation("UserFavourites")
  notifications       Notification[]       @relation("UserNotifications")
  refreshTokens       RefreshToken[]       @relation("UserRefreshTokens")
  passwordResetTokens PasswordResetToken[] @relation("UserPasswordResetTokens")
  reportsFiled        Report[]             @relation("ReporterReports")
  reportsReceived     Report[]             @relation("ReportedUserReports")

  @@index([role])
  @@map("users")
}

model RefreshToken {
  id         String   @id @default(uuid())
  userId     String   @map("user_id")
  tokenHash  String   @unique @map("token_hash")
  family     String
  isRevoked  Boolean  @default(false) @map("is_revoked")
  deviceInfo String?  @map("device_info")
  ipAddress  String?  @map("ip_address")
  expiresAt  DateTime @map("expires_at")
  createdAt  DateTime @default(now()) @map("created_at")
  updatedAt  DateTime @updatedAt @map("updated_at")

  user User @relation("UserRefreshTokens", fields: [userId], references: [id], onDelete: Cascade)

  @@index([userId, isRevoked])
  @@index([family])
  @@index([expiresAt])
  @@map("refresh_tokens")
}

model PasswordResetToken {
  id        String   @id @default(uuid())
  userId    String   @map("user_id")
  tokenHash String   @unique @map("token_hash")
  isUsed    Boolean  @default(false) @map("is_used")
  expiresAt DateTime @map("expires_at")
  createdAt DateTime @default(now()) @map("created_at")

  user User @relation("UserPasswordResetTokens", fields: [userId], references: [id], onDelete: Cascade)

  @@index([userId, isUsed, expiresAt])
  @@map("password_reset_tokens")
}

model Property {
  id              String    @id @default(uuid())
  ownerId         String    @map("owner_id")
  title           String
  description     String
  propertyType    String    @map("property_type") // "APARTMENT", "HOUSE", "DUPLEX", "TERRACE", "STUDIO", "PENTHOUSE", "COMMERCIAL"
  rentalPeriod    String    @default("YEARLY") @map("rental_period") // "YEARLY", "MONTHLY"
  price           Int       // Price in Nigerian Naira (NGN)
  displayAddress  String    @map("display_address") // Public address (e.g. "Admiralty Way, Lekki Phase 1")
  exactAddress    String    @map("exact_address")   // Private exact address (e.g. "Flat 4B, Plot 12, Block 8...")
  neighborhood    String
  city            String
  state           String
  approxLatitude  Float?    @map("approx_latitude")  // Fuzzed public map coordinate
  approxLongitude Float?    @map("approx_longitude") // Fuzzed public map coordinate
  exactLatitude   Float?    @map("exact_latitude")   // Private exact coordinate
  exactLongitude  Float?    @map("exact_longitude")  // Private exact coordinate
  bedrooms        Int
  bathrooms       Int
  toilets         Int       @default(1)
  isFurnished     Boolean   @default(false) @map("is_furnished")
  isServiced      Boolean   @default(false) @map("is_serviced")
  status          String    @default("DRAFT") // "DRAFT", "PENDING_REVIEW", "PUBLISHED", "UNAVAILABLE", "RENTED", "REJECTED", "ARCHIVED"
  featured        Boolean   @default(false)
  verified        Boolean   @default(false)
  reviewedById    String?   @map("reviewed_by_id")   // Latest moderation reviewer
  reviewedAt      DateTime? @map("reviewed_at")      // Latest moderation timestamp
  rejectionReason String?   @map("rejection_reason") // Latest rejection feedback
  pendingChanges  String?   @map("pending_changes")  // Staged JSON edits to published listings awaiting admin review
  createdAt       DateTime  @default(now()) @map("created_at")
  updatedAt       DateTime  @updatedAt @map("updated_at")
  deletedAt       DateTime? @map("deleted_at")       // Non-null only when status = 'ARCHIVED'

  // Relations
  owner           User              @relation("OwnerProperties", fields: [ownerId], references: [id], onDelete: Restrict)
  reviewedBy      User?             @relation("AdminReviewedProperties", fields: [reviewedById], references: [id], onDelete: SetNull)
  images          PropertyImage[]   @relation("PropertyImages")
  amenities       PropertyAmenity[] @relation("PropertyAmenities")
  favourites      Favourite[]       @relation("PropertyFavourites")
  viewingRequests ViewingRequest[]  @relation("PropertyViewingRequests")
  reports         Report[]          @relation("PropertyReports")

  @@index([ownerId])
  @@index([reviewedById])
  @@index([status, city, neighborhood])
  @@index([status, propertyType, price])
  @@index([status, bedrooms, bathrooms])
  @@index([status, createdAt(sort: Desc)])
  @@map("properties")
}

model PropertyImage {
  id           String   @id @default(uuid())
  propertyId   String   @map("property_id")
  imageUrl     String   @map("image_url")
  displayOrder Int      @default(0) @map("display_order")
  isCover      Boolean  @default(false) @map("is_cover")
  createdAt    DateTime @default(now()) @map("created_at")

  property Property @relation("PropertyImages", fields: [propertyId], references: [id], onDelete: Cascade)

  // Enforced via custom migration: CREATE UNIQUE INDEX idx_single_cover_image_per_property ON property_images(property_id) WHERE is_cover = 1;
  @@index([propertyId, displayOrder])
  @@map("property_images")
}

model Amenity {
  id        String   @id @default(uuid())
  name      String   @unique
  icon      String?
  createdAt DateTime @default(now()) @map("created_at")

  properties PropertyAmenity[] @relation("AmenityProperties")

  @@map("amenities")
}

model PropertyAmenity {
  propertyId String @map("property_id")
  amenityId  String @map("amenity_id")

  property Property @relation("PropertyAmenities", fields: [propertyId], references: [id], onDelete: Cascade)
  amenity  Amenity  @relation("AmenityProperties", fields: [amenityId], references: [id], onDelete: Cascade)

  @@id([propertyId, amenityId])
  @@index([amenityId])
  @@map("property_amenities")
}

model Favourite {
  id         String   @id @default(uuid())
  userId     String   @map("user_id")
  propertyId String   @map("property_id")
  createdAt  DateTime @default(now()) @map("created_at")

  user     User     @relation("UserFavourites", fields: [userId], references: [id], onDelete: Cascade)
  property Property @relation("PropertyFavourites", fields: [propertyId], references: [id], onDelete: Cascade)

  @@unique([userId, propertyId])
  @@index([userId])
  @@index([propertyId])
  @@map("favourites")
}

model ViewingRequest {
  id          String   @id @default(uuid())
  propertyId  String   @map("property_id")
  tenantId    String   @map("tenant_id")
  requestedAt DateTime @map("requested_at") // Exact UTC timestamp (displayed in Africa/Lagos)
  message     String?
  status      String   @default("PENDING") // "PENDING", "ACCEPTED", "REJECTED", "CANCELLED", "COMPLETED"
  hostNotes   String?  @map("host_notes")
  createdAt   DateTime @default(now()) @map("created_at")
  updatedAt   DateTime @updatedAt @map("updated_at")

  property Property @relation("PropertyViewingRequests", fields: [propertyId], references: [id], onDelete: Restrict)
  tenant   User     @relation("TenantViewingRequests", fields: [tenantId], references: [id], onDelete: Restrict)

  // Enforced via custom migration: CREATE UNIQUE INDEX idx_unique_active_viewing_request ON viewing_requests(tenant_id, property_id) WHERE status IN ('PENDING', 'ACCEPTED');
  @@index([tenantId, status])
  @@index([propertyId, status])
  @@map("viewing_requests")
}

model Notification {
  id        String    @id @default(uuid())
  userId    String    @map("user_id")
  type      String    // "LISTING_APPROVED", "VIEWING_ACCEPTED", etc.
  title     String
  message   String
  data      String?   // Stringified JSON payload
  readAt    DateTime? @map("read_at")
  createdAt DateTime  @default(now()) @map("created_at")

  user User @relation("UserNotifications", fields: [userId], references: [id], onDelete: Cascade)

  @@index([userId, readAt])
  @@map("notifications")
}

model Report {
  id             String   @id @default(uuid())
  reporterId     String   @map("reporter_id")
  propertyId     String?  @map("property_id")
  reportedUserId String?  @map("reported_user_id")
  reason         String
  description    String
  status         String   @default("PENDING") // "PENDING", "UNDER_REVIEW", "RESOLVED", "DISMISSED"
  createdAt      DateTime @default(now()) @map("created_at")
  updatedAt      DateTime @updatedAt @map("updated_at")

  reporter     User      @relation("ReporterReports", fields: [reporterId], references: [id], onDelete: Restrict)
  property     Property? @relation("PropertyReports", fields: [propertyId], references: [id], onDelete: Restrict)
  reportedUser User?     @relation("ReportedUserReports", fields: [reportedUserId], references: [id], onDelete: Restrict)

  // Enforced via SQLite table creation: CHECK ((property_id IS NOT NULL AND reported_user_id IS NULL) OR (property_id IS NULL AND reported_user_id IS NOT NULL))
  @@index([status])
  @@index([reporterId])
  @@index([propertyId])
  @@index([reportedUserId])
  @@map("reports")
}
```

---

## 11. Custom SQLite Migration DDL Statements & Developer Instructions

> **Critical Architecture Warning:**  
> Prisma ORM does not automatically generate SQLite table-level `CHECK` constraints or filtered partial unique indexes from standard schema attributes. Developers must **manually edit** the generated migration file to add these statements before applying the migration.

### Step-by-Step Developer Migration Workflow:

1. **Generate the migration file without applying it:**
   ```bash
   npx prisma migrate dev --create-only --name init_database_schema
   ```

2. **Open the newly created migration file:**  
   Locate `backend/prisma/migrations/<timestamp>_init_database_schema/migration.sql`.

3. **Check whether Prisma generated the two required `CHECK` constraints:**  
   Inspect the `CREATE TABLE "reports"` and `CREATE TABLE "properties"` statements.

4. **Manually insert missing `CHECK` constraints inside their corresponding `CREATE TABLE` statements:**  
   SQLite **does not support** adding check constraints as standalone statements or using `ALTER TABLE ... ADD CONSTRAINT`. They must be placed directly inside the table definition before the closing parenthesis:

   - **Inside `CREATE TABLE "reports"`:**
     ```sql
     CONSTRAINT "chk_report_exclusive_target" CHECK (
         ("property_id" IS NOT NULL AND "reported_user_id" IS NULL) OR
         ("property_id" IS NULL AND "reported_user_id" IS NOT NULL)
     )
     ```
   - **Inside `CREATE TABLE "properties"`:**
     ```sql
     CONSTRAINT "chk_property_archive_invariant" CHECK (
         ("status" = 'ARCHIVED' AND "deleted_at" IS NOT NULL) OR
         ("status" != 'ARCHIVED' AND "deleted_at" IS NULL)
     )
     ```

5. **Check whether Prisma generated the two required partial unique indexes:**  
   Inspect the bottom of `migration.sql` for `WHERE` filtered unique indexes.

6. **Manually add missing partial unique indexes after the corresponding tables have been created:**  
   Append these standalone statements after table creation:
   ```sql
   -- Enforce maximum of ONE active viewing request ('PENDING' or 'ACCEPTED') per tenant per property:
   CREATE UNIQUE INDEX IF NOT EXISTS idx_unique_active_viewing_request
   ON viewing_requests(tenant_id, property_id)
   WHERE status IN ('PENDING', 'ACCEPTED');

   -- Enforce maximum of ONE designated cover image per property:
   CREATE UNIQUE INDEX IF NOT EXISTS idx_single_cover_image_per_property
   ON property_images(property_id)
   WHERE is_cover = 1;
   ```

7. **Review the complete `migration.sql` file:**  
   Verify that all four protections (`chk_report_exclusive_target`, `chk_property_archive_invariant`, `idx_unique_active_viewing_request`, and `idx_single_cover_image_per_property`) are present exactly once with valid SQLite syntax.

8. **Apply the reviewed migration:**
   ```bash
   npx prisma migrate dev
   ```

> **Future Table-Recreation Migrations Warning:**  
> When future Prisma migrations alter SQLite tables via table recreation (`_prisma_new_*` -> copy -> drop -> rename), developers must inspect the generated `migration.sql` to ensure that both inline `CHECK` constraints are preserved in the temporary table DDL and that partial unique indexes are recreated.

---

## 12. Design Decisions & Assumptions

1. **Exclusive SQLite Database Engine for MVP:**  
   - *Rationale:* The MVP stack is SQLite with Prisma 5.10.2. Eliminates dual-provider assumptions to ensure unified testing and rapid local execution.
2. **Authoritative Password Hashing with Argon2id:**  
   - *Rationale:* Per `.agents/rules/security.md` and OWASP guidelines, Argon2id is selected exclusively over legacy algorithms. Configured with 64 MiB memory, 3 iterations, 4 parallelism threads, and 16-byte random salt to defend against GPU/ASIC cracking.
3. **Staged Moderation for Published Listing Edits (`pendingChanges`):**  
   - *Rationale:* Prevents malicious owners from bypassing moderation by editing live listings. Core public-facing attributes (title, price, address, specs, images, amenities) are staged in a serialized JSON payload while the live listing continues serving previously approved data. Avoids creating extra entities or altering the closed 17-transition state machine.
4. **Exact 17-Transition Closed State Machine:**  
   - *Rationale:* Strictly aligns the lifecycle diagram with the transition matrix. Covers operational flows such as admin revocation (`PUBLISHED -> REJECTED`), post-tenancy maintenance (`RENTED -> UNAVAILABLE`), and reactivation (`UNAVAILABLE -> PUBLISHED`), while maintaining `ARCHIVED` as an unalterable terminal state.
5. **Tenant-Only Favourites:**  
   - *Rationale:* Bookmarking listings is an exclusively prospective-tenant capability. Non-tenant roles (Landlords, Agents, Admins) are restricted from creating bookmark records, resolving permission ambiguities.
6. **`onDelete: Restrict` on Report Targets:**  
   - *Rationale:* Resolves the contradiction where `onDelete: SetNull` violated the rule that every report must target exactly one entity. Properties and users under inquiry are preserved via soft deletion (`ARCHIVED` and `isSuspended`), maintaining complete forensic compliance records.
7. **SQLite Inline `CHECK` Constraint Integration:**  
   - *Rationale:* SQLite rejects `ALTER TABLE ADD CONSTRAINT CHECK`. Declaring checks inline during `CREATE TABLE` in the initial migration enforces constraints at the engine level across development and testing.
8. **Strict Archive Invariant (`status = 'ARCHIVED'` <-> `deletedAt != NULL`):**  
   - *Rationale:* Prevents orphaned or inconsistent soft-deletion states. Both the database engine and application layers enforce that archived listings cannot be viewed in search or booked for tours.
9. **Multi-Tenant Scoped Viewing Authorization:**  
   - *Rationale:* Explicitly prevents address leakage across tenants. Disclosing `exactAddress` requires that the requesting tenant has an `ACCEPTED` viewing specifically for that listing.
10. **Latest Moderation Decision Scope:**  
    - *Rationale:* Stores `reviewedById`, `reviewedAt`, and `rejectionReason` directly on `Property` for the latest decision. Satisfies the MVP requirements without introducing an unrequested history join table.
11. **Prisma SQLite String Representation of Enums:**  
    - *Rationale:* Prisma 5.10.2 throws validation errors when declaring `enum` blocks with SQLite. String representation with Zod runtime validation satisfies SQLite compatibility while maintaining runtime type safety.
12. **Prisma Descending Sort Index Verification:**  
    - *Rationale:* Directly executed and verified that `@@index([status, createdAt(sort: Desc)])` is fully valid in Prisma 5.10.2 with SQLite without syntax errors.
13. **Unified `requestedAt` Timestamp with `Africa/Lagos` Display:**  
    - *Rationale:* Eliminates timezone ambiguities and separate string/date field drift. Internally stored as UTC and projected in WAT (`UTC+1`).
14. **Whole Naira Pricing (`Int`):**  
    - *Rationale:* Nigerian residential rental contracts transact in whole Naira (no kobo). Integer representation prevents floating-point inaccuracies.

---

*End of House Rental Database Architecture Document (Version 1.10.0).*
