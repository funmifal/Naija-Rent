# House Rental — Frontend Implementation Roadmap

**Role:** Senior React Native Architect, Mobile Security Engineer & Technical Lead  
**Project:** House Rental  
**Phase:** Frontend — Architecture & Integration Design  
**Status:** IMPLEMENTATION ROADMAP  
**Strategy:** Small, Verifiable, Sequential Feature Slices (Section 6, AGENTS.md)  
**Date:** November 23, 2026  

---

## 1. Execution Strategy & Quality Gates

In accordance with `AGENTS.md` (Section 6), the mobile application implementation is partitioned into **seven sequential, verifiable feature slices**.

Each slice represents an end-to-end vertical integration with clear acceptance criteria and quality gates. No slice is declared complete until:
1. `npm run typecheck` passes with zero errors.
2. `npm run lint` passes with zero warnings or errors.
3. Unit, component, and integration tests pass.
4. All four mandatory UI states (Loading, Success, Empty, Error) are verified.
5. Integration with the real backend API is verified without mocking backend endpoints.

```mermaid
flowchart LR
    S1["Slice 1:<br/>Foundation & Theme"] --> S2["Slice 2:<br/>Secure Auth & Session"]
    S2 --> S3["Slice 3:<br/>Discovery & Details"]
    S3 --> S4["Slice 4:<br/>Favourites & Inquiries"]
    S4 --> S5["Slice 5:<br/>Viewing Requests"]
    S5 --> S6["Slice 6:<br/>Host Management & Uploads"]
    S6 --> S7["Slice 7:<br/>Notifications & Admin"]
```

---

## 2. Feature Slice Breakdown

---

### Slice 1: Foundation, Theme & Navigation Shell

**Objective:** Establish the application foundation, design system token infrastructure, base UI primitives, and Expo Router navigation shell with multi-layered route protection.

#### Deliverables:
- **Dependencies Setup:** Verification of Expo SDK 50 packages (`expo-font`, `expo-router`, `@expo-google-fonts/plus-jakarta-sans`, `react-native-safe-area-context`, `react-native-svg`). *Note: Zero map dependencies or map API keys are needed for Slice 1.*
- **Theme Tokens:** Full implementation of `src/theme/` (`colors.ts`, `typography.ts`, `spacing.ts`, `radius.ts`, `shadows.ts`) adhering to `.agents/rules/design-system.md`.
- **UI Primitives:**
  - `Button.tsx` (Primary, Secondary, Outline, Danger, Ghost; activity spinners on loading).
  - `Input.tsx` (Floating label, error presentation, password visibility toggle).
  - `Card.tsx` (20px border radius, subtle elevation).
  - `Badge.tsx` (Status badges for listings and requests).
  - `PriceDisplay.tsx` (Formatted Nigerian Naira ₦ currency).
  - `LoadingSkeleton.tsx` (Shimmering placeholder components).
  - `EmptyState.tsx` (Contextual illustration, title, description, and call to action).
  - `ErrorState.tsx` (User-friendly error banner with retry trigger).
- **Navigation Shell & Route Guard:**
  - Root layout (`app/_layout.tsx`) with font loading splash screen (`<AppSplashScreen />`).
  - Reactive route protection hook (`useProtectedRoute`) handling the 8 mandatory states (Initial Loading, Unauthenticated, Authenticated, Role Isolation for Tenant/Landlord/Agent/Admin, Suspended Account, Expired Session, Logout, Role Changes).
  - Group-level layout boundary guards (`app/(tenant)/_layout.tsx`, `app/(landlord)/_layout.tsx`, `app/(admin)/_layout.tsx`).

#### Verification Gate:
- Typecheck: PASS (`npm run typecheck`).
- Lint: PASS (`npm run lint`).
- Component tests: Verification of UI primitives across all states.
- Navigation tests: Verification that unauthenticated users cannot access protected groups and role isolation is enforced.

---

### Slice 2: Secure Authentication & Session Management

**Objective:** Implement the complete authentication flow, hardware-backed secure storage, non-blocking token rotation with mutex locks, and session invalidation.

#### Deliverables:
- **Secure Storage Layer:** `src/services/storage/secureStore.ts` using `expo-secure-store` with Keychain / KeyStore encryption.
- **Centralized API Client:** `src/services/api/apiClient.ts` with Axios interceptors:
  - Generates `X-Request-Id: req_<uuid>` for every request.
  - Automatically attaches `Authorization: Bearer <accessToken>`.
  - Implements concurrency mutex for `POST /api/v1/auth/refresh`.
  - Purges tokens and emits `SESSION_EXPIRED` on family reuse revocation or account suspension.
- **Auth Context Provider:** `src/context/AuthContext.tsx` managing user profile state and credentials.
- **Screens:**
  - `(auth)/welcome.tsx`: Clean onboarding landing with login/register actions.
  - `(auth)/login.tsx`: Form validation (React Hook Form + Zod), anti-enumeration error handling.
  - `(auth)/register.tsx`: Role selection (`TENANT`, `LANDLORD`, `AGENT`; `ADMIN` excluded).
  - `(auth)/forgot-password.tsx`: Email recovery form with generic confirmation response.
  - `(auth)/reset-password.tsx`: **Strict compliance with the 5 Password-Reset Security Rules**:
    1. Token extracted strictly from query parameter (Universal Link / App Link routing; web fallback for users without the app).
    2. Token masked/hidden from UI view; never logged or saved to persistent storage.
    3. Client-side password complexity validation only (minimum 8 characters, uppercase, lowercase, number, symbol; backend executes Argon2id hashing).
    4. Payload `{ token, newPassword }` submitted to `POST /api/v1/auth/reset-password`.
    5. Immediate in-memory token purge and `router.replace('/(auth)/login')` upon success.
- **Navigation Guard:** `app/_layout.tsx` dynamic routing based on authentication status and user role.

#### Verification Gate:
- Typecheck & Lint: PASS.
- Automated tests: Registration, login, token refresh queue, password reset flow, and secure storage persistence.

---

### Slice 3: Property Discovery, Search & Property Details (Tenant Focus)

**Objective:** Implement the public property discovery feed, interactive filters, search queries, and high-fidelity property detail views with address privacy.

#### Deliverables:
- **Discovery Service & Hooks:** `src/services/api/property.service.ts` (`listPublic`, `getById`, `listAmenities`).
- **Home Feed Screen (`(tenant)/(tabs)/index.tsx`):**
  - Featured properties carousel.
  - Property category filter chips (Apartment, House, Duplex, Terrace, Studio).
  - Recent listings list with pull-to-refresh and infinite pagination.
- **Search Screen (`(tenant)/(tabs)/search.tsx`):**
  - Debounced search bar.
  - Filter bottom sheet (`modals/filter-sheet.tsx`): city, price range, bedrooms, bathrooms, furnished, serviced, amenities.
  - 4 UI states (Loading skeletons, property cards list, empty search results, error state with retry).
- **Property Details Screen (`app/(tenant)/property/[id].tsx`):**
  - Hero image carousel with pagination dots.
  - Price display in ₦ / year or ₦ / month.
  - Property facts chips (Bedrooms, Bathrooms, Toilets, Furnished status).
  - Full amenities grid with icons.
  - **Address Privacy & Map Strategy:**
    - Displays public `displayAddress`, `neighborhood`, `city`, and `state`. Exact address is strictly omitted.
    - **Milestone 3A (Core):** Implements abstracted `<PropertyLocationMap />` component using stylized static map snapshot or coordinates placeholder with fuzzed radius circle based on `approxLatitude` and `approxLongitude`. **Zero production Google Maps API keys required for development/testing.**
    - **Milestone 3B (Native Builds):** Interactive native map view (`react-native-maps`) activated when native build targets are configured (EAS Build / Xcode / Android Studio) with `GOOGLE_MAPS_API_KEY` injected.
  - Direct *"Schedule Viewing"* and *"Contact Host"* action buttons.

#### Verification Gate:
- Typecheck & Lint: PASS.
- Address Privacy Test: Verification that `exactAddress`, `exactLatitude`, and `exactLongitude` never render on public views.
- 4-State UI Test: Verified loading skeletons, empty results, and error retries.

---

### Slice 4: Favourites & In-App Contact Inquiries

**Objective:** Implement tenant saved listings (favourites) with optimistic UI updates and in-app host contact inquiries.

#### Deliverables:
- **Favourites Service & Hooks:** `src/services/api/favourite.service.ts` (`POST /favourites`, `DELETE /favourites/:id`, `GET /favourites`).
- **Optimistic Heart Toggle:** `src/components/property/PropertyCard.tsx` interactive heart button with instant UI response and rollback on network failure.
- **Saved Listings Screen (`(tenant)/(tabs)/saved.tsx`):**
  - Full saved properties list with pull-to-refresh.
  - Standardized empty state (`"No Saved Properties Yet"` with explore trigger).
- **Contact Host Modal (`modals/contact-host.tsx`):**
  - Accesses host permitted contact info via `GET /properties/:id/contact`.
  - Form submission for in-app message inquiry via `POST /properties/:id/contact`.
  - Address privacy maintained (exact address remains hidden).

#### Verification Gate:
- Typecheck & Lint: PASS.
- Favourites tests: Add favourite, remove favourite, duplicate prevention, optimistic rollback.

---

### Slice 5: Viewing Requests & Inspections Lifecycle

**Objective:** Deliver the complete viewing request booking flow for tenants, inbound request management for hosts, and exact address disclosure gating.

#### Deliverables:
- **Viewing Request Service & Hooks:** `src/services/api/viewing.service.ts` integrating all 9 viewing request endpoints:
  1. `POST /api/v1/viewing-requests` (Create request)
  2. `GET /api/v1/viewing-requests/my-requests` (Tenant viewing history)
  3. `GET /api/v1/viewing-requests/inbound` (Host inbound requests)
  4. `GET /api/v1/viewing-requests/:id` (Viewing inspection detail with data isolation)
  5. `POST /api/v1/viewing-requests/:id/accept` (Host accept action)
  6. `POST /api/v1/viewing-requests/:id/reject` (Host reject action)
  7. `POST /api/v1/viewing-requests/:id/cancel` (Tenant/Admin cancel action)
  8. `POST /api/v1/viewing-requests/:id/complete` (Host mark completed)
  9. `PATCH /api/v1/viewing-requests/:id/status` (Operational status transition)
- **Booking Submission Screen (`(tenant)/booking/request.tsx`):**
  - Visual calendar date and time picker.
  - Optional tenant introduction message.
  - Submission to `POST /api/v1/viewing-requests`.
  - Duplicate booking prevention handling.
- **Tenant Requests Screen (`(tenant)/(tabs)/requests.tsx`):**
  - Status tabs: All, Pending, Accepted, Completed, Cancelled.
  - Viewing request cards showing property summary and inspection date/time.
  - **Exact Address Disclosure:** `exactAddress` and host direct phone/email are rendered **only** when request status is `ACCEPTED`.
  - Cancel action button (allowed for `PENDING` or `ACCEPTED` requests).
- **Host Inbound Requests Screen (`(landlord)/(tabs)/requests.tsx`):**
  - Inbound booking requests list.
  - Modal actions: Accept request (with host notes), Reject request (with feedback), Mark as Completed.

#### Verification Gate:
- Typecheck & Lint: PASS.
- Privacy Gating Test: Verification that exact address is hidden for `PENDING`, `REJECTED`, or `CANCELLED` requests, and revealed only for `ACCEPTED`.
- Lifecycle State Tests: Verified Accept, Reject, Cancel, Complete transitions.

---

### Slice 6: Landlord & Agent Property Management & Image Upload (FR-14)

**Objective:** Deliver the host property management portfolio, listing creation wizard, operational status updates, and FR-14 compliant image upload flows.

#### Deliverables:
- **Host Portfolio Dashboard (`(landlord)/(tabs)/index.tsx`):**
  - Overview metrics (Total properties, published, rented, draft, active viewings).
  - Quick action to create listing.
- **Host Listings Catalog (`(landlord)/(tabs)/listings.tsx`):**
  - Filterable by status: All, Published, Draft, Under Review, Rented, Unavailable.
  - Operational status toggle (Published $\leftrightarrow$ Rented $\leftrightarrow$ Unavailable).
- **Property Creation Wizard (`(landlord)/property/create.tsx`):**
  - Multi-step form (Basic Details, Location & Fuzzing, Specifications, Amenities, Pricing).
  - Creates property in `DRAFT` status via `POST /api/v1/properties`.
- **Image Upload Management (`(landlord)/property/[id]/photos.tsx`):**
  - `expo-image-picker` with client-side 5MB and format validation (JPEG, PNG, WebP).
  - **Draft Listings:** Dispatches to `POST /properties/:id/images` (direct live gallery upload).
  - **Published Listings (Staged Edits):** Dispatches to `POST /properties/:id/images/stage` (saved to staged images table awaiting review).
  - Designate cover image action (`PATCH /properties/:id/images/:imageId/cover`).
  - Delete photo action (`DELETE /properties/:id/images/:imageId`).
- **Submit for Review Action:** Transitions draft listing to `PENDING_REVIEW` (`POST /properties/:id/submit`).
- **Staged Edits for Published Listings:** Staged changes form submission with CAS `currentVersion` concurrency check (`POST /properties/:id/pending-edits`).

#### Verification Gate:
- Typecheck & Lint: PASS.
- Upload Integration Tests: 5MB rejection, MIME check, live vs staged upload endpoints, cover photo assignment.

---

### Slice 7: Notifications Center, Abuse Reports & Administrator Console

**Objective:** Implement user notification center, fraud/spam report submission, and administrative moderation/user management consoles.

#### Deliverables:
- **Notification Center (`(tenant)/notifications/index.tsx` & `(landlord)/notifications/index.tsx`):**
  - Real-time unread badge count via polling (`GET /notifications/unread-count`).
  - Paginated notifications feed.
  - Mark single read on tap (`PATCH /notifications/:id/read`).
  - Mark all as read button (`PATCH /notifications/read-all`).
- **Report Abuse Modal (`modals/report-listing.tsx`):**
  - Target selection (Property XOR User).
  - Controlled reason selection (`FRAUD`, `SPAM`, `HARASSMENT`, `INAPPROPRIATE_CONTENT`, etc.).
  - Submission to `POST /api/v1/reports`.
- **Administrator Console (`(admin)/`):**
  - Dashboard (`index.tsx`): Platform health and user counts.
  - Moderation Queue (`moderation/`): Pending property listings and staged edits review (Approve / Reject with feedback).
  - User Directory (`users/`): Search users, inspect profile & listings, suspend user (`POST /users/:id/suspend`), unsuspend user (`POST /users/:id/unsuspend`).
  - Reports Queue (`reports/`): Inspect reported listings/users, update status (`INVESTIGATING`, `RESOLVED`, `DISMISSED`) with resolution notes.

#### Verification Gate:
- Typecheck & Lint: PASS.
- Admin RBAC Tests: Verifying unprivileged users cannot access `(admin)` routes.
- Notification & Report flow tests.

---

## 3. Definition of Complete for Frontend

A feature slice or screen is officially declared complete only when:
1. **Requirements Compliance:** Verified against `PRD.md` and `.agents/rules/`.
2. **API Verification:** Fully integrated with real backend endpoints; zero mocked endpoints.
3. **Mandatory UI States:** Explicit handling of Loading, Success, Empty, and Error states.
4. **Security & Privacy:** Zero plaintext token storage (`expo-secure-store` only), exact address gating enforced, contact privacy protected.
5. **Quality Gates:** 100% pass on TypeScript typecheck (`tsc --noEmit`), ESLint, and automated tests.
6. **Design System:** Pixel-accurate alignment with brand colors, typography scale, 8px grid spacing, and 20px card radius.
