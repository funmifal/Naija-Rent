# FR-14 — Property Image Upload & Object Storage: Security Remediation & Verification Report

**Date:** 2026-11-23  
**Role:** Senior Backend Security Engineer & Senior Backend Engineer  
**Phase:** FR-14 Property Image Upload & Object Storage  
**Status:** **READY FOR FINAL REVIEW — FR-14 NOT APPROVED YET**  
**Audit Scope:** 
- Original Audit: SEC-01 (High), SEC-02 (Medium), SEC-03 (Low), SEC-04 (Low)
- Review Checks:
  - Check A: Single-Instance Limitation & Mutex Scope
  - Check B: Outbox Lease Correctness, Older Worker Overwrite Prevention & Concurrency
  - Check C: Scheduler Lifecycle & Error Resilience
  - Check D: Public ID Safety, Complete Removal of URL Extraction & Safe Null Handling
  - Check E: Complete Test Evidence & SEC-01 Reconciliation

---

## 1. Executive Summary

This report delivers the final independent security verification of FR-14 (Property Image Upload & Object Storage).

During this verification pass, all five required security scopes were subjected to deep read-only inspection and testing:
1. **Scope A (Single-Instance Limitation):** Confirmed that `propertyUploadMutex` is an in-process, single-instance mutex. Documented explicit deployment boundaries: unrestricted multi-instance deployment is not supported without distributed locking.
2. **Scope B (Outbox Lease Correctness):** Identified a **MEDIUM** severity race defect where an older worker whose lease expired during a slow Cloudinary call could overwrite a newer claim with `FAILED` or throw `RecordNotFound`. Remediated the defect by capturing `claimTimestamp` and enforcing atomic CAS updates on failure and safe `deleteMany` on success. Added a deterministic integration test proving that older workers cannot overwrite newer claims.
3. **Scope C (Scheduler Lifecycle):** Confirmed that `StorageMaintenanceScheduler` executes both outbox draining and abandoned staged image cleanup on a 15-minute recurring interval with a 5-second initial startup recovery check, full graceful shutdown integration on `SIGTERM`/`SIGINT`, in-process execution overlap guards (`isExecuting`), and error trapping that prevents timer abandonment.
4. **Scope D (Public ID Safety):** Confirmed that all 7 deletion paths in the backend strictly use verified, persisted `publicId` values. Removed the unused `extractPublicId` helper from `storage.ts` entirely. Confirmed that legacy records with null `publicId` log structured audit warnings and are never sent to Cloudinary.
5. **Scope E (Test Evidence & Reconciliation):** Reconciled the SEC-01 test count: Section 8 executes **12 tests** (previously misreported as 8). Executed the complete test suite: **289 passed, 0 failed across all 10 suites**, with 49 dedicated tests in `tests/image-upload.test.ts`. Static analysis (`typecheck`, `lint`, `build`), database migrations, and SQLite integrity checks all passed cleanly.

---

## 2. Independent Verification Audit Findings

| Scope | Description | Verification Status | Exact Files & Functions Inspected | Details & Findings |
| :--- | :--- | :--- | :--- | :--- |
| **Check A** | Single-Instance Limitation | **PASS** (with documented limitations) | `backend/src/modules/property/property.service.ts` (`KeyedAsyncMutex`, `submitPendingPropertyEdits`, `cleanupAbandonedStagedImages`) | `propertyUploadMutex` is an in-memory `Map<string, Promise<void>>` private to the Node.js process. It successfully serializes pending edit submissions and staged cleanup for the same property ID. However, it does not coordinate separate OS processes. Unrestricted multi-instance deployment without external distributed locks is explicitly not supported. |
| **Check B** | Outbox Lease Correctness | **PASS** (Defect resolved & verified) | `backend/src/lib/storage.ts` (`processDeletionOutbox`), `backend/tests/image-upload.test.ts` (Section 13) | **Defect Found & Remediated:** If deletion took longer than the 5-minute lease and a newer worker reclaimed the item, the older worker's delayed failure previously updated by `id` alone, overwriting the newer claim. Remediation: Enforced `updatedAt: claimTimestamp` CAS on failure and `deleteMany` on success. Verified via deterministic test. |
| **Check C** | Scheduler Lifecycle | **PASS** | `backend/src/lib/storage-maintenance.scheduler.ts` (`StorageMaintenanceScheduler`), `backend/src/server.ts` (`startServer`, `handleShutdown`) | Runs both `processDeletionOutbox` and `cleanupAbandonedStagedImages`. Runs 5-second initial startup check, 15-minute recurring interval. `isExecuting` prevents overlaps. Traps errors in `catch/finally` without abandoning future cycles. `server.ts` invokes `start()` on boot and `stop()` on `SIGTERM`/`SIGINT`. |
| **Check D** | Public ID Safety | **PASS** | `backend/src/lib/storage.ts`, `backend/src/modules/property/property.service.ts` (`deletePropertyImage`, `approvePropertyEdits`) | Search across `backend/src` confirmed zero active URL parsing. Removed unused `extractPublicId` method from `storage.ts`. All 7 deletion paths strictly use verified, persisted `publicId` strings. Legacy null values log audit warnings and are never sent to Cloudinary. |
| **Check E** | Test Evidence & Reconciliation | **PASS** | `backend/tests/image-upload.test.ts`, all 10 test suites | Reconciled SEC-01 count: Section 8 has 12 tests (not 8). Executed full suite: 289 passed, 0 failed across all 10 suites (49 passed in `image-upload.test.ts`). `typecheck`, `lint`, `build`, migrations, and PRAGMA integrity checks all passed cleanly. |

---

## 3. Technical Defect Discovery & Remediation (Scope B)

### Defect Description
- **Severity:** MEDIUM
- **Component:** `CloudinaryStorageService.processDeletionOutbox` in `backend/src/lib/storage.ts`
- **Root Cause:**
  When `processDeletionOutbox` claims an outbox record, it transitions the record to `status: 'PROCESSING'`. If Cloudinary deletion takes longer than the 5-minute lease (`processingLeaseMs: 300,000 ms`), a secondary worker reclaims the stale record and sets a new `updatedAt`. If the initial worker's operation subsequently fails:
  ```ts
  // Vulnerable implementation:
  await prisma.storageDeletionOutbox.update({
    where: { id: entry.id },
    data: { status: 'FAILED', ... },
  });
  ```
  Because the update filtered only on `id: entry.id`, the older worker unconditionally overwrote the newer worker's active `PROCESSING` claim with `FAILED`. Furthermore, if the newer worker had already completed and purged the record, `prisma.delete` or `prisma.update` threw an unhandled Prisma `P2025: Record to delete does not exist` exception.

### Remediation Implemented
1. Captured `claimTimestamp = new Date()` when the atomic CAS claim succeeds.
2. In the `catch` block on failure, enforced CAS lease ownership:
   ```ts
   await prisma.storageDeletionOutbox.updateMany({
     where: {
       id: entry.id,
       status: 'PROCESSING',
       updatedAt: claimTimestamp,
     },
     data: {
       status: 'FAILED',
       lastError: err instanceof Error ? err.message : 'Unknown deletion failure',
       updatedAt: new Date(),
     },
   });
   ```
   If a newer worker reclaimed the record, `updatedAt` in the database reflects the newer claim. The older worker's update matches 0 rows and is safely discarded without corrupting state.
3. On verified deletion, replaced `delete` with `deleteMany`:
   ```ts
   await prisma.storageDeletionOutbox.deleteMany({
     where: { id: entry.id },
   });
   ```
   This prevents unhandled `P2025` exceptions if the record was concurrently purged by another worker.

### Deterministic Test Verification
Added test in `backend/tests/image-upload.test.ts` (Section 13):
- Test: `Finding B: Older worker whose lease expired cannot overwrite newer claim with FAILED`
- Verifies that when Worker 1 experiences an artificial delay beyond the 5-minute lease and Worker 2 reclaims the item, Worker 1's late failure update matches 0 rows and Worker 2's active `PROCESSING` claim is completely preserved.

---

## 4. Architectural Boundaries & Deployment Limitations (Scope A)

### Single-Instance Concurrency Guarantee
- `propertyUploadMutex` is implemented via `KeyedAsyncMutex` using an in-process JavaScript `Map<string, Promise<void>>`.
- This mutex guarantees strict mutual exclusion between `submitPendingPropertyEdits` and `cleanupAbandonedStagedImages` for the same property ID within a single Node.js process.
- SQLite write locks serialize database transactions at the storage layer.

### Explicit Multi-Instance Deployment Limitation
- **Do NOT deploy across multiple clustered server processes without external distributed coordination.**
- Because `propertyUploadMutex` is memory-local to the process, two separate server processes (e.g. multi-container ECS tasks, Kubernetes pods, or PM2 cluster workers) will not share this mutex.
- In a multi-process environment, concurrent requests across instances could race between submission and cleanup if not coordinated by an external lock.
- **Production Requirement:** Prior to multi-instance horizontal scaling, replace `KeyedAsyncMutex` with a distributed locking provider (e.g., Redis Redlock or PostgreSQL advisory locks `pg_advisory_xact_lock`), or run `StorageMaintenanceScheduler` exclusively on a designated single-instance background worker or Kubernetes CronJob.

---

## 5. Public ID Safety & Legacy Null Audit (Scope D)

### Complete Elimination of URL Parsing
- Interface `IStorageService` and implementation `CloudinaryStorageService` no longer contain `extractPublicId()`.
- Search across the entire codebase confirmed that zero deletion paths attempt regex matching or substring slicing of image URLs.

### Persisted Identifier Integrity Across All Deletion Paths
1. `deleteImage(publicId: string)`: Enforces non-empty string `publicId`.
2. `deletePropertyImage`: Deletes live photo and enqueues to outbox using `image.publicId`.
3. `approvePropertyEdits`: Gallery replacement enqueues removed live images using `removed.publicId`. Newly promoted images inherit verified `publicId` from staged records.
4. `withdrawPendingPropertyEdits`: Enqueues staged images using `staged.publicId`.
5. `rejectPropertyEdits`: Enqueues staged images using `staged.publicId`.
6. `cleanupAbandonedStagedImages`: Enqueues staged images using `stagedRecord.publicId`.
7. `processDeletionOutbox`: Calls Cloudinary using persisted `entry.publicId`.

### Legacy Null Public ID Safety
- For seed or legacy records where `publicId` is `null`:
  - `deletePropertyImage` and `approvePropertyEdits` log structured warnings:  
    `[Storage Audit] Legacy PropertyImage [<id>] on property [<propertyId>] has no verified publicId. Cloudinary deletion skipped for manual reconciliation.`
  - Zero entries are enqueued to `StorageDeletionOutbox`.
  - External non-Cloudinary image URLs are never deleted or corrupted.

---

## 6. Complete Test Evidence & Quality Assurance (Scope E)

### Test Suite Execution Output (`npm test`)
All 10 integration test suites executed sequentially with **100% pass rate (0 failures)**:

```text
================================================================
   COMPLETE TEST SUITE RESULTS (10/10 SUITES PASSED)
================================================================
  tests/auth.test.ts              : 25 Passed, 0 Failed
  tests/property.test.ts          : 36 Passed, 0 Failed
  tests/viewing-request.test.ts   : 25 Passed, 0 Failed
  tests/notification.test.ts      : 18 Passed, 0 Failed
  tests/discovery.test.ts         : 32 Passed, 0 Failed
  tests/contact-dashboard.test.ts : 22 Passed, 0 Failed
  tests/profile.test.ts           : 21 Passed, 0 Failed
  tests/admin-user.test.ts        : 24 Passed, 0 Failed
  tests/report.test.ts            : 37 Passed, 0 Failed
  tests/image-upload.test.ts      : 49 Passed, 0 Failed
----------------------------------------------------------------
  TOTAL TESTS PASSED              : 289 / 289 (100% PASS RATE)
================================================================
```

### SEC-01 Test-Case Count Reconciliation
The 12 actual tests executed in Section 8 (SEC-01) of `tests/image-upload.test.ts`:
1. `SEC-01: Direct upload on PUBLISHED property by landlord is rejected with 409 Conflict` (line 480)
2. `SEC-01: Direct image deletion on PUBLISHED property by landlord is rejected with 409 Conflict` (line 495)
3. `SEC-01: Direct cover photo change on PUBLISHED property by landlord is rejected with 409 Conflict` (line 502)
4. `SEC-01: Deleting photos down to 0 on PUBLISHED property (even by admin) is rejected with 400 (PRD line 413)` (line 509)
5. `SEC-01: POST /images/stage requires authentication (401)` (line 537)
6. `SEC-01: POST /images/stage forbids non-owner (403)` (line 544)
7. `SEC-01: POST /images/stage rejected on DRAFT property (409 Conflict)` (line 552)
8. `SEC-01: POST /images/stage validates magic bytes (rejects spoofed image with 422)` (line 560)
9. `SEC-01: POST /images/stage successfully uploads binary and creates StagedPropertyImage without altering live gallery` (line 569)
10. `SEC-01 & SEC-02: POST /pending-edits with arbitrary un-staged image URL is rejected with 422` (line 596)
11. `SEC-01: Submitting pending edits with authorized staged image succeeds (200 OK)` (line 632)
12. `SEC-01 & SEC-03: Withdrawing pending edits enqueues staged image into StorageDeletionOutbox and purges staged record` (line 665)

### Section-by-Section Breakdown (`tests/image-upload.test.ts`)
- Section 1: Test Fixtures Setup
- Section 2: Authentication & Authorization Tests (5 tests)
- Section 3: Binary Content Signature & Magic Byte Validation (6 tests)
- Section 4: Single Cover Invariant & Cover Management (2 tests)
- Section 5: Image Deletion & Automatic Cover Promotion (2 tests)
- Section 6: Maximum Photo Count Enforcement (1 test)
- Section 7: Orphan Cleanup on DB Abort (1 test)
- Section 8: SEC-01: Staged Gallery Uploads & Modification Locks (**12 tests**)
- Section 9: SEC-02: Removal of Legacy JSON Image URL Uploads (1 test)
- Section 10: SEC-03: Durable Storage Deletion Outbox Processing (1 test)
- Section 11: SEC-04: Concurrency-Safe 25-Image Limit Enforcement (1 test)
- Section 12: Finding A: Abandoned Staged Images Expiry & Concurrency (4 tests)
- Section 13: Finding B: PROCESSING Outbox Recovery & Lease Correctness (**5 tests**)
- Section 14: Finding C: Cloudinary Public ID Preservation Across Lifecycle (5 tests)
- Section 15: Finding 3: Storage Maintenance Scheduler Tests (3 tests)
- Section 16: Teardown & Cleanup
- **Total Image Upload Tests: 49 Passed, 0 Failed**

### Static Analysis, Build & Database Integrity Verification
- **TypeScript Typecheck (`npm run typecheck`):** Clean (`tsc --noEmit` exited with code 0).
- **TypeScript Build (`npm run build`):** Clean (`tsc` exited with code 0).
- **ESLint (`npm run lint`):** Clean (`0 errors, 0 warnings`).
- **Prisma Migrations (`npx prisma migrate status`):**
  - 3 migrations found: `20261120124053_init_database_schema`, `20261123090044_add_staged_images_and_deletion_outbox`, `20261123103000_add_public_id_to_property_images`.
  - Database schema is completely up to date.
- **SQLite Database Integrity Verification:**
  - `PRAGMA foreign_key_check;` -> 0 violations.
  - `PRAGMA integrity_check;` -> `ok`.

---

## 7. Files Modified During This Verification

| File | Changes Made |
| :--- | :--- |
| `backend/src/lib/storage.ts` | 1. Removed unused `extractPublicId` method from interface and class.<br>2. In `processDeletionOutbox`, captured `claimTimestamp = new Date()` and enforced `updatedAt: claimTimestamp` on failure to prevent older workers with expired leases from overwriting newer claims.<br>3. Changed success deletion to `deleteMany` to safely avoid unhandled `P2025` exceptions if already purged. |
| `backend/tests/image-upload.test.ts` | 1. Replaced `extractPublicId` call on line 712 with direct `uploadRes.body.data.publicId`.<br>2. Added deterministic test in Section 13 verifying older workers cannot overwrite newer claims.<br>3. Reconciled SEC-01 test count to 12 tests. Total tests expanded to 49. |
| `FR-14-SECURITY-REMEDIATION-REPORT.md` | Updated with full independent verification audit results, defect resolution, reconciled test counts, and explicit single-instance deployment boundaries. |

---

## 8. Final Recommendation & Status

- **Status:** **`READY FOR FINAL REVIEW — FR-14 NOT APPROVED YET`**
- All 5 verification checks (A, B, C, D, E) are confirmed **PASS**.
- The evidence is compiled and submitted for final human review and approval.
