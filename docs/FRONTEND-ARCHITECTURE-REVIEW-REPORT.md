# House Rental — Frontend Architecture & Integration Design Review Report

**Role:** Senior React Native Architect, Mobile Security Engineer & Technical Lead  
**Project:** House Rental  
**Phase:** Frontend Architecture Review & Verification  
**Task:** Correct Identified Architecture Inconsistencies Before User Approval  
**Status:** **READY FOR USER APPROVAL**  
**Date:** November 23, 2026  

---

## 1. Executive Summary

A comprehensive, production-grade frontend architecture, API integration contract, security design, and implementation roadmap have been audited, corrected, and verified for the House Rental mobile application.

All identified architectural inconsistencies have been resolved through rigorous inspection of the running Express router table and backend source code:
1. **Endpoint Inventory Recounted:** Verified exactly **61 mounted endpoints** (1 root service metadata route + 60 API endpoints under `/api/v1`) across **9 domain route modules**. Viewing Requests endpoints corrected from 8 to 9; Notifications endpoints corrected from 6 to 7.
2. **Password-Reset Architecture Corrected:** Removed all suggestions of client-side Argon2id hashing. Defined client-side password complexity validation, server-side Argon2id hashing, mobile Universal Links / App Links handling, responsive web fallback handling, safe in-memory token isolation, and navigation history cleanup.
3. **Expo Router Navigation Guard Corrected:** Replaced undefined route-check claims with an implementable, reactive multi-layered protection strategy (`useProtectedRoute` with `useSegments()`, `useRouter()`, and `AuthContext`) covering the 8 mandatory lifecycle states: Initial loading splash screen gate, Unauthenticated users, Authenticated users, Role enforcement across all 4 roles (`TENANT`, `LANDLORD`, `AGENT`, `ADMIN`), Suspended accounts (`/(auth)/suspended`), Expired sessions (401 refresh failure cleanup), Logout, and real-time Role changes.
4. **Map Integration Clarified:** Decoupled map integration from the application foundation. Confirmed backend coordinate DTO fields (`approxLatitude` / `approxLongitude` on public listings vs `exactLatitude` / `exactLongitude` on private listings). Established that initial development and testing do NOT require production Google Maps API keys, with native map SDK configuration deferred to native build milestones.
5. **Cross-Document Agreement Verified:** All four architectural specifications have been updated and are in complete, 100% agreement. Zero application or backend source files were modified.

### Authoritative Architecture Specifications:
1. [`docs/FRONTEND-ARCHITECTURE.md`](file:///Users/mac/Desktop/Naija%20Rent/docs/FRONTEND-ARCHITECTURE.md) — Directory structure, Expo Router navigation trees, multi-layered route protection, 4-state UI contracts, and decoupled map architecture.
2. [`docs/FRONTEND-API-INTEGRATION.md`](file:///Users/mac/Desktop/Naija%20Rent/docs/FRONTEND-API-INTEGRATION.md) — Exhaustive mapping of all 61 verified backend endpoints across 9 domains, Axios interceptors, request correlation (`X-Request-Id`), token refresh concurrency mutex, and DTO specifications.
3. [`docs/FRONTEND-SECURITY-DESIGN.md`](file:///Users/mac/Desktop/Naija%20Rent/docs/FRONTEND-SECURITY-DESIGN.md) — Hardware-backed `expo-secure-store` architecture, token reuse defense, the 5 mandatory password-reset security rules, Universal Links / App Links, web fallback, exact address privacy, and host contact privacy.
4. [`docs/FRONTEND-IMPLEMENTATION-ROADMAP.md`](file:///Users/mac/Desktop/Naija%20Rent/docs/FRONTEND-IMPLEMENTATION-ROADMAP.md) — Seven sequential, verifiable feature slices with strict quality gates, clarifying map decoupling and endpoint alignment.

---

## 2. Architecture Corrections Summary

### 2.1 Correction 1: Backend Endpoint Inventory & Domain Reconciliation

- **Runtime Inspection Method:** Verified directly against Express router stack in `backend/dist/app.js` and route source files in `backend/src/`.
- **Accurate Domain Count:** Exactly **9 domain route modules** mounted in `app.ts`:
  1. Health & System (`app.ts` root + `backend/src/routes/health.routes.ts`)
  2. Authentication & Session (`backend/src/modules/auth/auth.routes.ts`)
  3. Properties, Discovery & Host Management (`backend/src/modules/property/property.routes.ts`)
  4. Viewing Requests (`backend/src/modules/viewing-request/viewing-request.routes.ts`)
  5. Notifications (`backend/src/modules/notification/notification.routes.ts`)
  6. Favourites (`backend/src/modules/favourite/favourite.routes.ts`)
  7. Dashboard (`backend/src/modules/dashboard/dashboard.routes.ts`)
  8. Admin User Moderation (`backend/src/modules/admin/admin.routes.ts`)
  9. Abuse & Fraud Reporting (`backend/src/modules/report/report.routes.ts`)
- **Accurate Endpoint Count:** Exactly **61 mounted endpoints** (60 API routes under `/api/v1` + 1 root metadata route `GET /`):

| Domain Module | Base Mount Path | Endpoints | Key Routes & Corrected Items |
|---|---|:---:|---|
| **Domain 1: Health & System** | `/` & `/api/v1` | **2** | `GET /` (Root Service Metadata), `GET /api/v1/health` (Health Check). |
| **Domain 2: Auth & Session** | `/api/v1/auth` | **9** | `POST /register`, `POST /login`, `POST /refresh`, `POST /logout`, `POST /forgot-password`, `POST /reset-password`, `GET /me`, `PATCH /me`, `POST /change-password`. |
| **Domain 3: Properties & Host** | `/api/v1/properties` | **22** | `GET /amenities`, `GET /`, `GET /my-listings`, `GET /moderation-queue`, `POST /`, `POST /:id/submit`, `POST /:id/withdraw`, `POST /:id/moderate`, `PATCH /:id/status`, `POST /:id/pending-edits`, `POST /:id/pending-edits/withdraw`, `POST /:id/pending-edits/moderate`, `POST /:id/images` (Live), `POST /:id/images/stage` (Staged), `POST /:id/images/upload` (Alias), `DELETE /:id/images/:imageId`, `PATCH /:id/images/:imageId/cover`, `GET /:id/contact`, `POST /:id/contact`, `GET /:id`, `PATCH /:id`, `DELETE /:id`. |
| **Domain 4: Viewing Requests** | `/api/v1/viewing-requests` | **9** | **Corrected from 8 to 9:** `POST /` (Create), `GET /my-requests` (Tenant list), `GET /inbound` (Host list), `GET /:id` (Inspection detail), `POST /:id/accept`, `POST /:id/reject`, `POST /:id/cancel`, `POST /:id/complete`, `PATCH /:id/status` (Operational status transition). |
| **Domain 5: Notifications** | `/api/v1/notifications` | **7** | **Corrected from 6 to 7:** `GET /unread-count`, `PATCH /read-all`, `POST /read-all` (Convenience method), `GET /`, `PATCH /:id/read`, `GET /:id`, `DELETE /:id`. |
| **Domain 6: Favourites** | `/api/v1/favourites` | **3** | `POST /` (Save), `GET /` (List), `DELETE /:propertyId` (Remove). |
| **Domain 7: Dashboard** | `/api/v1/dashboard` | **1** | `GET /` (Summary metrics for host/admin). |
| **Domain 8: Admin Users** | `/api/v1/admin` | **4** | `GET /users`, `GET /users/:id`, `POST /users/:id/suspend`, `POST /users/:id/unsuspend`. |
| **Domain 9: Abuse Reports** | `/api/v1/reports` & `/api/v1/admin/reports` | **4** | `POST /reports` (Submit), `GET /admin/reports` (Queue), `GET /admin/reports/:id` (Details), `PATCH /admin/reports/:id` (Moderate). |
| **GRAND TOTAL** | — | **61** | **61 Mounted Express Endpoints (60 `/api/v1` + 1 Root `/`)** |

---

### 2.2 Correction 2: Password-Reset Security Architecture

- **Elimination of Client Argon2id Claims:**
  All claims suggesting the mobile client executes Argon2id hashing or complexity validation have been removed. The mobile client validates password strength requirements only; the backend remains exclusively responsible for Argon2id hashing (`@node-rs/argon2` with 64 MiB memory, 3 iterations, 4 parallelism threads).
- **Approved Resend Link Format (AUDIT-SEC-P2-04):**
  `${PASSWORD_RESET_URL_BASE}?token=<rawResetToken>`
  The query string strictly contains **only** the `token` parameter. No user email, user ID, or PII is ever embedded in the reset URL.
- **Universal Links & App Links Integration:**
  Configured via `apple-app-site-association` (iOS) and `.well-known/assetlinks.json` (Android) for domain `https://houserental.app`. Tapping the link in an email client automatically opens the mobile application directly to `app/(auth)/reset-password.tsx`.
- **Handling When App is Not Installed (Web Fallback):**
  If the link is clicked on desktop or on a device where the application is not installed, the HTTPS link resolves in the browser to `https://houserental.app/reset-password?token=XYZ`. A lightweight, responsive web fallback reset form allows the user to securely submit `{ token, newPassword }` to `POST /api/v1/auth/reset-password` without being locked out of their account.
- **Safe In-Memory Handling & Disposal:**
  - Token is extracted via `useLocalSearchParams<{ token?: string }>()`.
  - Stored strictly in React component memory; never written to `AsyncStorage`, `expo-secure-store`, SQLite, or device logs.
  - The token is completely hidden/masked in the UI.
  - Upon receiving HTTP 200 `{ success: true, message: ... }`, component state token is immediately set to `null` and navigation history is replaced using `router.replace('/(auth)/login')`, wiping the reset screen and query parameters from active history.

---

### 2.3 Correction 3: Expo Router Navigation Architecture

A concrete, implementable multi-layered route protection strategy has been defined using Expo Router layouts and protected route groups:
1. **Initial Loading Gate (No FOUC):**
   - While `isLoading === true` (reading `expo-secure-store` tokens and verifying via `GET /api/v1/auth/me`), `app/_layout.tsx` renders `<AppSplashScreen />`. Child navigators and screens are not mounted, completely eliminating flash of unauthenticated or unauthorized content.
2. **Unauthenticated Users:**
   - When `!user && !isLoading`, any access outside `(auth)` is redirected to `/(auth)/welcome`.
3. **Authenticated Users:**
   - When authenticated, access to `(auth)` screens automatically redirects to the user's role landing group: `/(tenant)/(tabs)`, `/(landlord)/(tabs)`, or `/(admin)`.
4. **Role Enforcement (`TENANT`, `LANDLORD`, `AGENT`, `ADMIN`):**
   - Strict cross-role isolation prevents tenants from accessing landlord or admin screens, and vice versa.
5. **Suspended Accounts:**
   - Intercepts `user.isSuspended === true`, blocks access to operational groups, and routes to `/(auth)/suspended` with a clear Logout option.
6. **Expired Sessions:**
   - Axios 401 interceptor clears tokens from `expo-secure-store` and invokes `clearSession()`, resetting `AuthContext`, triggering immediate transition to `/(auth)/login`.
7. **Logout:**
   - Calls `POST /api/v1/auth/logout`, purges `expo-secure-store`, resets context state, and transitions route to `/(auth)/welcome`.
8. **Real-Time Role Changes:**
   - Reactive guard detects updated role in `AuthContext` (from `GET /auth/me`) and redirects the user to their new authorized domain root.
9. **Defense-in-Depth Group Layouts:**
   - Group layouts (`app/(tenant)/_layout.tsx`, `app/(landlord)/_layout.tsx`, `app/(admin)/_layout.tsx`) assert role requirements directly with `<Redirect href="/(auth)/login" />` fallback before mounting stacks.

---

### 2.4 Correction 4: Map Integration & Coordinate Privacy

- **Backend Coordinate Verification:**
  - Public property listings (`PublicPropertyDto`): expose `approxLatitude: number | null` and `approxLongitude: number | null` alongside textual location (`displayAddress`, `neighborhood`, `city`, `state`). Coordinates are fuzzed by the backend to obscure exact building locations.
  - Private property listings (`PrivatePropertyDto`): expose `exactAddress: string`, `exactLatitude: number | null`, `exactLongitude: number | null` strictly for authorized users (owner, admin, or accepted viewing tenant).
- **Decoupled Development Strategy:**
  - Slices 1 and 2 require **zero map dependencies** and **no map API keys**.
  - Slice 3 (Discovery) initially implements textual address badges and an abstracted placeholder component `<PropertyLocationMap />` that renders a stylized static map snapshot or coordinates placeholder with fuzzed radius circle without requiring native Google Maps SDK setup.
  - Native Google Maps integration (`react-native-maps`) and native API keys (`GOOGLE_MAPS_API_KEY`) become necessary ONLY when native interactive map views are configured for device testing (Slice 3 Milestone B / native build preparation), NOT during initial development or Expo Go prototyping.

---

## 3. Cross-Document Consistency Verification

All four core architectural specifications were cross-checked and verified for complete alignment:

| Document | Endpoint Total | Password Reset Role | Navigation Guard | Map Integration Strategy | Status |
|---|:---:|---|---|---|:---:|
| `docs/FRONTEND-ARCHITECTURE.md` | **61** | Client complexity check only; Server Argon2id; Deep-link & web fallback | Concrete `useProtectedRoute` + Group layouts | Decoupled; No API keys in Slice 1; Native in Slice 3B | **VERIFIED** |
| `docs/FRONTEND-API-INTEGRATION.md` | **61** | Reset DTO `{ token, newPassword }`; Server Argon2id | Mapped across 9 domains; 401 session clearance | Fuzzed `approx` vs `exact` coordinates documented | **VERIFIED** |
| `docs/FRONTEND-SECURITY-DESIGN.md` | **61** | 5 Rules enforced; No client Argon2id; Memory purge; Universal Links | Suspended interception & session invalidation | Address privacy & fuzzy coordinate protection | **VERIFIED** |
| `docs/FRONTEND-IMPLEMENTATION-ROADMAP.md` | **61** | Slice 2 enforces 5 Rules; No client Argon2id; Memory purge | Slice 1 implements navigation shell & route guards | Slice 1 no maps; Slice 3A abstracted; Slice 3B native | **VERIFIED** |

---

## 4. Confirmation of Zero Code Modification

In strict compliance with instructions:
- **Zero backend files were modified.**
- **Zero mobile application files were modified or scaffolded.**
- **No dependencies were installed.**
- **No database or migrations were altered.**
- **No placeholder endpoints were invented.**

---

## 5. Final Status

```text
STATUS: READY FOR USER APPROVAL
```

*The corrected frontend architecture, endpoint inventory, security design, and implementation roadmap are complete, consistent, verified against the backend implementation, and ready for your approval.*
