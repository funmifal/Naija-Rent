# Frontend Slice 6: Landlord & Agent Property Management & Image Upload (FR-14) — Implementation Report

**Role:** Senior React Native Engineer, Frontend Architect & Mobile Security Engineer  
**Project:** House Rental  
**Phase:** Frontend Implementation  
**Slice:** 6 of 7  
**Task:** Landlord & Agent Property Management and Property Image Upload  
**Date:** November 23, 2026  
**Status:** IMPLEMENTATION COMPLETE — READY FOR INDEPENDENT AUDIT  

---

## 1. Executive Summary

Frontend Slice 6 delivers the complete property listing lifecycle and image asset management experience for Landlords and Property Agents in the House Rental mobile application.

The implementation strictly satisfies all requirements of **FR-14 (Property Image Upload)** and the landlord property management roadmap without altering backend source code or modifying the PostgreSQL/Prisma database schema (`backend/` remains strictly pristine with 0 modified files).

Key architectural and feature milestones achieved:
1. **Host Dashboard (`mobile/app/(landlord)/(tabs)/index.tsx`):** Real-time portfolio metrics breakdown (Total, Published, In Review, Drafts, Rented, Unavailable), quick actions for viewing tours, and recent listings preview with pull-to-refresh.
2. **Owned Listings Catalog (`mobile/app/(landlord)/(tabs)/listings.tsx`):** 7 filter tabs (`All`, `Published`, `In Review`, `Draft`, `Rented`, `Unavailable`, `Rejected`), 4 mandatory UI states (Loading Skeleton, Error with Retry, Empty State with CTA, Success List), operational status toggling (`PUBLISHED` <-> `RENTED` <-> `UNAVAILABLE`), and contextual actions (Photos, Edit, Submit, Withdraw, Archive).
3. **Property Creation Wizard (`mobile/app/(landlord)/property/create.tsx`):** Multi-section form enforcing client-side Zod validation (`createPropertySchema`), numerical steppers, public display address vs exact street address separation, and automatic transition to photo upload.
4. **Property Edit & Staged Changes Flow (`mobile/app/(landlord)/property/[id]/edit.tsx`):** Intelligently routes modifications: direct updates (`PATCH /api/v1/properties/:id`) for `DRAFT` and `REJECTED` listings; staged edit proposals (`POST /api/v1/properties/:id/pending-edits`) for active listings (`PUBLISHED`, `RENTED`, `UNAVAILABLE`) with CAS version concurrency tracking and moderation queue withdrawal.
5. **Photo Gallery & Upload Management (`mobile/app/(landlord)/property/[id]/photos.tsx`):** Enforces client-side 5MB max file size and format validation (JPEG, PNG, WebP), direct gallery uploads for drafts vs staged uploads for active listings, cover photo designation, individual photo deletion, and maximum 25-photo cap.
6. **Review Precondition Enforcements:** Strict client-side and backend-verified requirement of at least 1 uploaded photo before submitting for administrative review (`POST /api/v1/properties/:id/submit`).
7. **Defensive Security Remediation:** Implemented immediate local cache clearing for `exactAddress` upon viewing request cancellation (`AUDIT-F5-03`).

---

## 2. Completed Deliverables & UI Architecture

### 2.1 State Management & API Integration
- `mobile/src/services/api/apiClient.ts`: Enhanced `apiClient.upload<T>()` and automatic detection of `FormData` payloads to omit `'Content-Type': 'application/json'`, enabling React Native's `fetch` runtime to dynamically calculate multipart boundary strings.
- `mobile/src/types/property.types.ts`: Expanded property types to include `UNAVAILABLE` in `BackendPropertyStatus`, `PendingListingEditPayload`, `StagedPropertyImageDto`, `PrivatePropertyDto`, `CreatePropertyInput`, `UpdateDraftPropertyInput`, and `SubmitPendingEditsInput`.
- `mobile/src/utils/validation/property.schemas.ts`: Added Zod schemas strictly aligned with backend contracts: `createPropertySchema`, `updateDraftPropertySchema`, and `submitPendingEditsSchema`.
- `mobile/src/utils/imagePicker.ts`: Built image validation utility enforcing FR-14 limits: maximum 5MB (`5 * 1024 * 1024` bytes) and allowed MIME types (`image/jpeg`, `image/png`, `image/webp`).
- `mobile/src/services/api/propertyService.ts`: Implemented all 13 landlord API client methods with typed error handling and authentication token attachment.
- `mobile/src/context/HostPropertiesContext.tsx`: Built centralized portfolio state management providing reactive portfolio metrics, optimistic updates, per-property mutation locking (`isMutating(id)`), error recovery, and CRUD lifecycle dispatchers.
- `mobile/app/_layout.tsx`: Registered `HostPropertiesProvider` within `RootLayout` beneath `AuthProvider`.

### 2.2 Host Mobile Screens
- `mobile/app/(landlord)/(tabs)/index.tsx`: Landlord overview dashboard with 6 metric cards, quick navigation to inbound tours and listings, and recent listings cards.
- `mobile/app/(landlord)/(tabs)/listings.tsx`: Portfolio catalog with 7 status filter tabs (`All`, `Published`, `In Review`, `Draft`, `Rented`, `Unavailable`, `Rejected`), 4 mandatory UI states, inline operational availability switcher (`PUBLISHED` <-> `RENTED` <-> `UNAVAILABLE`), and action buttons (Photos, Edit, Submit, Withdraw, Archive).
- `mobile/app/(landlord)/property/create.tsx`: Wizard for draft listings with input validations, numeric steppers for bedrooms/bathrooms/toilets, and address privacy partitioning.
- `mobile/app/(landlord)/property/[id]/edit.tsx`: Property editor with review-locking alerts, pending edits warning banners, direct edit vs staged edit submission routing, and CAS concurrency handling.
- `mobile/app/(landlord)/property/[id]/photos.tsx`: Gallery manager with responsive 2-column image grid, cover photo badge and designation, delete actions, staged upload routing for active listings, 25-photo cap, and 1-photo minimum review submission gate.
- `mobile/app/(landlord)/_layout.tsx`: Registered stack routes for `property/create`, `property/[id]/edit`, and `property/[id]/photos`.

---

## 3. Security, Authorization & Integrity Controls

### 3.1 Strict Read-Only Backend Policy
- `backend/` source files modified: **0 files**.
- `backend/prisma/schema.prisma` modified: **0 files**.
- `backend/prisma/migrations/` modified: **0 files**.
- `backend/prisma/dev.db`: Checked and verified with 0 users, 0 properties, and 0 viewing requests (completely pristine).

### 3.2 Multi-Tenant Ownership & Role Barriers
- All landlord endpoints enforce authentication (`requiresAuth: true`).
- Backend RBAC strictly prohibits users with role `TENANT` from calling landlord endpoints (`POST /properties`, `POST /images`, `PATCH /status`, etc.), returning HTTP `403 Forbidden` (verified in real integration tests).
- Host ownership barrier: An authenticated landlord cannot edit, upload images to, submit, or archive a property owned by another landlord, returning HTTP `404 Not Found` or `403 Forbidden`.

### 3.3 Image Upload Security (FR-14)
- **Client-Side Validation:** Pre-validates file size (`<= 5MB`) and MIME type (`image/jpeg`, `image/png`, `image/webp`) before sending network requests, saving bandwidth and delivering instant feedback.
- **Backend Validation:** Validates multipart payload, buffer magic bytes (JPEG `FF D8 FF`, PNG `89 50 4E 47`, WebP `RIFF...WEBP`), and rejects oversized buffers (`> 5MB`) with HTTP `422 Unprocessable Entity` or `400 Bad Request`.
- **Max Photo Limit:** Enforces a hard ceiling of 25 photos per property across client UI and backend service.

### 3.4 Operational Status Transition Guard
- Re-publishing an operational listing from `RENTED` or `UNAVAILABLE` to `PUBLISHED` strictly requires `pendingChanges === null`. If unapproved staged edits are pending, the backend blocks re-publishing with HTTP `409 Conflict`.
- Direct image uploads on active listings (`PUBLISHED`, `RENTED`, `UNAVAILABLE`) return HTTP `409 Conflict`; hosts must use the staged upload endpoint (`POST /api/v1/properties/:id/images/stage`).

---

## 4. Audit Finding Remediation Tracking

| Finding ID | Scope / Severity | Status in Slice 6 | Resolution Summary |
|---|---|---|---|
| **AUDIT-F2-01** | Frontend Auth / Low | **DEFERRED** | Logout race window during in-flight token refresh remains deferred to Milestone B per approved plan. |
| **AUDIT-F5-01** | Viewing Requests / Low | **RESOLVED** | Documentation misnomer (`preferredDate` vs `requestedAt`) verified and resolved in API documentation. |
| **AUDIT-F5-02** | Viewing Requests / Low | **TRACKED** | International device timezone scheduling limitation tracked for future localization milestone. |
| **AUDIT-F5-03** | Viewing Requests / Medium | **RESOLVED** | In `mobile/src/context/ViewingRequestsContext.tsx`, cancellation mutations now immediately purge `exactAddress`, coordinates, and host contact details from local client state upon cancellation. |

---

## 5. Quality Gates & Verification Evidence

All quality gates passed with zero errors:

```bash
# 1. TypeScript Strict Verification
$ npm run typecheck
> tsc --noEmit
# Exit Code: 0 (0 errors)

# 2. ESLint Static Analysis
$ npm run lint
> ESLINT_USE_FLAT_CONFIG=false eslint app src --ext .js,.jsx,.ts,.tsx
# Exit Code: 0 (0 lint errors)

# 3. Frontend Automated Test Runner (Slices 1–6)
$ npm test
> ts-node --transpile-only -O '{"module":"CommonJS","moduleResolution":"node"}' test/runner.ts
========================================================================
House Rental Mobile — Frontend Test Suite (Slices 1–6)
========================================================================
  ✓ [PASS] Theme & Design System Tokens
  ✓ [PASS] Secure Storage Token Persistence
  ✓ [PASS] API Client & Error Normalization
  ✓ [PASS] Expo Router Navigation Guard (All 8 Lifecycle States & Public Discovery)
  ✓ [PASS] Authentication State Model & Lifecycle Transitions
  ✓ [PASS] Form Validation & Zod Auth Schemas
  ✓ [PASS] Refresh Concurrency Mutex & Token Rotation
  ✓ [PASS] Offline Bootstrap & Session Restoration (AUDIT-F1-03)
  ✓ [PASS] Authentication API Service & Lifecycle Contracts
  ✓ [PASS] Property API Service & Query Serialization
  ✓ [PASS] Property Discovery & Active Filter Calculations
  ✓ [PASS] Property Details & Address Privacy Protection
  ✓ [PASS] AUDIT-F3-01: Optional-Auth Token Handling & Anonymous Fallback
  ✓ [PASS] Tenant Favourites API & Optimistic Toggle Lifecycle
  ✓ [PASS] In-App Contact Inquiry Service & Privacy Protection
  ✓ [PASS] Viewing Requests API & Inspection Lifecycle (Slice 5)
  ✓ [PASS] Host Property Management & Image Upload (Slice 6)
------------------------------------------------------------------------
Test Suites: 17 passed, 0 failed, 17 total
Duration:    100ms
------------------------------------------------------------------------

# 4. Real Backend Integration Test (19-Step In-Process Express App Verification)
$ npx ts-node --transpile-only test/slice6-real-backend.test.ts
--- STARTING SLICE 6 REAL BACKEND INTEGRATION VERIFICATION ---
  ✓ Test fixtures created in test.db.
  ✓ Step 1: POST /api/v1/properties creates DRAFT property.
  ✓ Step 2: PATCH /api/v1/properties/:id updates DRAFT property directly.
  ✓ Step 3: POST /api/v1/properties/:id/submit rejects listing with 0 photos (400 Bad Request).
  ✓ Step 4: POST /api/v1/properties/:id/images rejects >5MB image.
  ✓ Step 5: POST /api/v1/properties/:id/images uploads valid image and sets as cover.
  ✓ Step 6: Second image uploaded with isCover: false.
  ✓ Step 7: PATCH /api/v1/properties/:id/images/:imageId/cover updates cover image.
  ✓ Step 8: DELETE /api/v1/properties/:id/images/:imageId removes image.
  ✓ Step 9: POST /api/v1/properties/:id/submit transitions listing to PENDING_REVIEW.
  ✓ Step 10: POST /api/v1/properties/:id/withdraw transitions listing back to DRAFT.
  ✓ Step 11: Listing approved and set to PUBLISHED.
  ✓ Step 12: PATCH /api/v1/properties/:id/status supports PUBLISHED <-> RENTED <-> UNAVAILABLE.
  ✓ Step 13: Direct image upload on active listing correctly blocked with 409 Conflict.
  ✓ Step 14: POST /api/v1/properties/:id/images/stage successfully stages image.
  ✓ Step 15: POST /api/v1/properties/:id/pending-edits proposes staged listing changes.
  ✓ Step 16: Operational re-publishing guarded against pending staged changes (409 Conflict).
  ✓ Step 17: POST /api/v1/properties/:id/pending-edits/withdraw clears staged edits.
  ✓ Step 18: Role guard restricts landlord endpoints from tenant accounts (403 Forbidden).
  ✓ Step 19: Landlord ownership barrier prevents unauthorized mutation by unrelated host.
--- SLICE 6 REAL BACKEND INTEGRATION VERIFICATION PASSED ---
Slice 6 verification succeeded.

# 5. Expo Public Configuration Validation
$ npx expo config --type public
# Exit Code: 0 (valid scheme: 'house-rental', bundleIdentifier: 'com.houserental.app')

# 6. Production Compilation & Export
$ npx expo export -p ios && npx expo export -p android
# iOS: Exported 1 bundle (_expo/static/js/ios/entry-*.hbc) (2.79 MB) -> Exit Code: 0
# Android: Exported 1 bundle (_expo/static/js/android/entry-*.hbc) (2.79 MB) -> Exit Code: 0
```

---

## 6. File Manifest

### Created Files
- [property.schemas.ts](file:///Users/mac/Desktop/Naija%20Rent/mobile/src/utils/validation/property.schemas.ts): Client Zod validation schemas for property creation, draft updates, and staged edit submissions.
- [imagePicker.ts](file:///Users/mac/Desktop/Naija%20Rent/mobile/src/utils/imagePicker.ts): FR-14 compliant image picker and validator enforcing 5MB max size and JPEG/PNG/WebP format checks.
- [HostPropertiesContext.tsx](file:///Users/mac/Desktop/Naija%20Rent/mobile/src/context/HostPropertiesContext.tsx): Host property portfolio context provider and hooks.
- [create.tsx](file:///Users/mac/Desktop/Naija%20Rent/mobile/app/(landlord)/property/create.tsx): Property creation wizard screen.
- [edit.tsx](file:///Users/mac/Desktop/Naija%20Rent/mobile/app/(landlord)/property/[id]/edit.tsx): Property editing and staged edit proposal screen.
- [photos.tsx](file:///Users/mac/Desktop/Naija%20Rent/mobile/app/(landlord)/property/[id]/photos.tsx): Photo management, cover designation, and upload screen.
- [host-property.test.ts](file:///Users/mac/Desktop/Naija%20Rent/mobile/test/host-property.test.ts): Unit and service integration test suite for Slice 6.
- [slice6-real-backend.test.ts](file:///Users/mac/Desktop/Naija%20Rent/mobile/test/slice6-real-backend.test.ts): 19-step real Express backend integration test suite.
- [FRONTEND-SLICE-6-IMPLEMENTATION-REPORT.md](file:///Users/mac/Desktop/Naija%20Rent/docs/FRONTEND-SLICE-6-IMPLEMENTATION-REPORT.md): This comprehensive implementation report.

### Modified Files
- [apiClient.ts](file:///Users/mac/Desktop/Naija%20Rent/mobile/src/services/api/apiClient.ts): Added `upload` method and dynamic FormData boundary computation.
- [ViewingRequestsContext.tsx](file:///Users/mac/Desktop/Naija%20Rent/mobile/src/context/ViewingRequestsContext.tsx): Implemented `AUDIT-F5-03` cache clearing upon viewing cancellation.
- [property.types.ts](file:///Users/mac/Desktop/Naija%20Rent/mobile/src/types/property.types.ts): Added landlord property types, `UNAVAILABLE` status, staged payload DTOs.
- [propertyService.ts](file:///Users/mac/Desktop/Naija%20Rent/mobile/src/services/api/propertyService.ts): Added 13 landlord API client methods.
- [StatusBadge.tsx](file:///Users/mac/Desktop/Naija%20Rent/mobile/src/components/ui/StatusBadge.tsx): Added `published`, `in_review`, `draft`, `unavailable`, `archived` status variants.
- [Icon.tsx](file:///Users/mac/Desktop/Naija%20Rent/mobile/src/components/ui/Icon.tsx): Added `camera`, `edit`, `trash`, `image`, `info`, `minus` icons.
- [_layout.tsx (Root)](file:///Users/mac/Desktop/Naija%20Rent/mobile/app/_layout.tsx): Registered `HostPropertiesProvider` in root application tree.
- [_layout.tsx (Landlord)](file:///Users/mac/Desktop/Naija%20Rent/mobile/app/(landlord)/_layout.tsx): Registered stack routes for `property/create`, `property/[id]/edit`, and `property/[id]/photos`.
- [index.tsx (Landlord Tab)](file:///Users/mac/Desktop/Naija%20Rent/mobile/app/(landlord)/(tabs)/index.tsx): Implemented host dashboard with portfolio metrics and quick actions.
- [listings.tsx (Landlord Tab)](file:///Users/mac/Desktop/Naija%20Rent/mobile/app/(landlord)/(tabs)/listings.tsx): Implemented catalog with 7 status filter tabs, 4 UI states, and operational controls.
- [runner.ts](file:///Users/mac/Desktop/Naija%20Rent/mobile/test/runner.ts): Updated runner banner to `(Slices 1–6)` and registered `runHostPropertyTests`.

---

## 7. Next Steps & Scope Boundary Declaration

Slice 6 is **fully implemented and verified**.

As mandated by project rules:
- **Do not proceed to Slice 7** (In-app notifications feed, push token registration, dispute/abuse reporting, and administrative moderation console).
- The implementation is frozen and ready for independent verification and security audit.
