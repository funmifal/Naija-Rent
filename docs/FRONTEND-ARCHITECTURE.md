# House Rental — Frontend Architecture Specification

**Role:** Senior React Native Architect, Mobile Security Engineer & Technical Lead  
**Project:** House Rental  
**Phase:** Frontend — Architecture & Integration Design  
**Status:** ARCHITECTURE DESIGN  
**Approved Stack:** React Native, Expo (SDK 50+), TypeScript (Strict), Expo Router (v3+)  
**Date:** November 23, 2026  

---

## 1. Architectural Principles & Vision

The House Rental mobile application is engineered as a production-grade, secure, and resilient client for tenants, landlords, property agents, and platform administrators.

### Core Architecture Tenets:
1. **Source of Truth Alignment:** The backend REST API is the authoritative source for data validation, business logic, authorization, and security. The mobile client never bypasses, anticipates, or assumes server behavior.
2. **Strict Role-Gated Navigation:** Navigation trees are dynamically decoupled by authentication state and user role (`TENANT`, `LANDLORD`, `AGENT`, `ADMIN`).
3. **Resilient Session Management:** Hardware-backed secure storage (`expo-secure-store`) for access and refresh tokens, automatic non-blocking token rotation with concurrent lock protection, and immediate session invalidation on token family reuse or account suspension.
4. **Mandatory 4-State UI Contract:** Every data-dependent view rigorously renders:
   - **Loading:** Shimmering skeletons or non-blocking indicators.
   - **Success:** High-fidelity data rendering.
   - **Empty:** Contextual illustrations, clear explanations, and action triggers.
   - **Error:** Human-friendly messages with retry capability, without raw server trace leaks.
5. **Design System Fidelity:** Strict adherence to the grounded, calming visual identity defined in `.agents/rules/design-system.md` (Forest Green, Warm Sand, Cream, Charcoal, Soft Terracotta, 20px card radius, 8px grid).
6. **Zero-Trust Client Security:** Protection of exact property addresses, client-side PII sanitization, and strict URL parameter extraction for password resets.

---

## 2. Comprehensive Project Directory Structure

The application adopts the official Expo Router file-based routing architecture under `mobile/app/` paired with a clean, domain-driven structure in `mobile/src/`:

```text
mobile/
├── assets/                          # Static brand assets, fonts, illustrations, splash screens
│   ├── fonts/                       # Plus Jakarta Sans font files
│   ├── images/                      # Onboarding illustrations, placeholder avatars, empty states
│   └── icons/                       # Platform-specific adaptive icons and favicon
│
├── app/                             # Expo Router file-based routes & layouts
│   ├── _layout.tsx                  # Root app layout (Fonts, Providers, Splash, Navigation Guard)
│   ├── index.tsx                    # Route gatekeeper / splash router
│   │
│   ├── (auth)/                      # Unauthenticated Auth Route Group
│   │   ├── _layout.tsx              # Auth stack navigator layout
│   │   ├── welcome.tsx              # Onboarding / initial landing screen
│   │   ├── login.tsx                # Email & password login screen
│   │   ├── register.tsx             # Role-based user registration screen
│   │   ├── forgot-password.tsx      # Email recovery request screen
│   │   └── reset-password.tsx       # New password entry screen (token query param)
│   │
│   ├── (tenant)/                    # Tenant Route Group (Role: TENANT)
│   │   ├── _layout.tsx              # Tenant layout with role guard
│   │   ├── (tabs)/                  # Bottom Tab Navigator
│   │   │   ├── _layout.tsx          # 5-tab bar configuration (Home, Search, Saved, Requests, Profile)
│   │   │   ├── index.tsx            # Tenant Home (Featured, Recent, Categories)
│   │   │   ├── search.tsx           # Interactive search, filters & map/list discovery
│   │   │   ├── saved.tsx            # Favourites & saved listings feed
│   │   │   ├── requests.tsx         # Tenant inspection booking history & active viewings
│   │   │   └── profile.tsx          # Tenant account, security, preferences & logout
│   │   │
│   │   ├── property/                # Property detail stack
│   │   │   └── [id].tsx             # Detailed listing screen (photos, amenities, fuzzed map, contact)
│   │   │
│   │   ├── booking/                 # Viewing request booking flow
│   │   │   └── request.tsx          # Date/time picker, message form, booking submission
│   │   │
│   │   └── notifications/           # User notification center
│   │       └── index.tsx            # Notification list with unread filtering & read-all trigger
│   │
│   ├── (landlord)/                  # Landlord & Agent Route Group (Roles: LANDLORD, AGENT)
│   │   ├── _layout.tsx              # Host layout with role guard
│   │   ├── (tabs)/                  # Bottom Tab Navigator
│   │   │   ├── _layout.tsx          # 4-tab bar (Dashboard, Listings, Inbound Requests, Profile)
│   │   │   ├── index.tsx            # Host Portfolio Dashboard (metrics, pipeline, recent activity)
│   │   │   ├── listings.tsx         # Host property catalog (Draft, Pending Review, Published, Rented)
│   │   │   ├── requests.tsx         # Inbound viewing requests management
│   │   │   └── profile.tsx          # Host profile, contact info, security & logout
│   │   │
│   │   ├── property/                # Listing creation & editing flows
│   │   │   ├── create.tsx           # Multi-step property creation wizard
│   │   │   ├── [id]/edit.tsx        # Edit draft / stage edits for published listing
│   │   │   └── [id]/photos.tsx      # Image upload gallery, cover selection, staged uploads
│   │   │
│   │   └── requests/
│   │       └── [id].tsx             # Inspection detail inspection, Accept/Reject/Complete modals
│   │
│   ├── (admin)/                     # Administrator Route Group (Role: ADMIN)
│   │   ├── _layout.tsx              # Admin layout with role guard
│   │   ├── index.tsx                # Admin Dashboard (platform statistics, system health)
│   │   ├── moderation/              # Listing moderation queue
│   │   │   ├── index.tsx            # Pending property listings review list
│   │   │   └── [id].tsx             # Review detail, Approve/Reject decision with feedback
│   │   ├── reports/                 # Fraud & abuse report queue
│   │   │   ├── index.tsx            # Reports list (pending, investigating, resolved)
│   │   │   └── [id].tsx             # Report investigation detail, status update & resolution notes
│   │   └── users/                   # Platform user management
│   │       ├── index.tsx            # User directory search & role filtering
│   │       └── [id].tsx             # User detail, suspension toggle & active listings summary
│   │
│   └── modals/                      # Shared Overlays & Dialogs
│       ├── report-listing.tsx       # Flag listing / user report submission modal
│       ├── contact-host.tsx         # Contact host inquiry modal
│       └── filter-sheet.tsx         # Full-screen search filter bottom sheet
│
├── src/
│   ├── components/                  # Component Library
│   │   ├── ui/                      # Base primitives (design-system.md compliant)
│   │   │   ├── Avatar.tsx           # User avatar with placeholder fallback
│   │   │   ├── Badge.tsx            # Status indicator badge (Available, Pending, Rented, etc.)
│   │   │   ├── BottomSheet.tsx      # Draggable bottom sheet container
│   │   │   ├── Button.tsx           # Primary, Secondary, Outline, Danger, Ghost buttons
│   │   │   ├── Card.tsx             # Surface card container (20px border radius)
│   │   │   ├── EmptyState.tsx       # Standardized 0-item state illustration & action
│   │   │   ├── ErrorState.tsx       # Standardized error presentation with retry button
│   │   │   ├── FilterChip.tsx       # Category and filter selection pill
│   │   │   ├── Icon.tsx             # SVG icon wrapper (Lucide / custom SVG icons)
│   │   │   ├── IconButton.tsx       # Circular or square interactive icon trigger
│   │   │   ├── Input.tsx            # Controlled text input with floating label & error message
│   │   │   ├── LoadingSkeleton.tsx  # Shimmering skeleton loader placeholders
│   │   │   ├── Modal.tsx            # Accessible modal dialog wrapper
│   │   │   ├── PriceDisplay.tsx     # Nigerian Naira (NGN) formatted price display
│   │   │   ├── PropertyFact.tsx     # Bed, bath, toilet, size metadata chip
│   │   │   ├── SearchBar.tsx        # Debounced search input with filter button
│   │   │   └── SectionHeader.tsx    # Section title with optional action link
│   │   │
│   │   ├── property/                # Domain-specific property components
│   │   │   ├── AmenityGrid.tsx      # Amenity icon grid
│   │   │   ├── ImageGallery.tsx     # Property image gallery with indicator & full-screen zoom
│   │   │   ├── LocationMap.tsx      # Approximate area circle map (fuzzy coordinates)
│   │   │   ├── PropertyCard.tsx     # Horizontal & vertical property listing card
│   │   │   ├── PropertyForm.tsx     # Reusable listing creation & editing form fields
│   │   │   └── StagedChangesBanner.tsx # Banner showing pending edits awaiting moderation
│   │   │
│   │   ├── viewing/                 # Domain-specific viewing request components
│   │   │   ├── ViewingCard.tsx      # Tenant & host inspection booking status card
│   │   │   ├── DateTimePicker.tsx   # Calendar & time slot selector
│   │   │   └── StatusTimeline.tsx   # Visual lifecycle indicator (Pending -> Accepted -> Completed)
│   │   │
│   │   └── notification/            # Domain-specific notification components
│   │       ├── NotificationItem.tsx # Notification row with read indicator & navigation
│   │       └── NotificationBadge.tsx # Unread count badge for tabs & header
│   │
│   ├── context/                     # React Context State Providers
│   │   ├── AuthContext.tsx          # Auth state, user profile, tokens, login/logout actions
│   │   ├── NetworkContext.tsx       # Connectivity monitoring & offline queue triggers
│   │   └── NotificationContext.tsx  # Polling/refreshing unread notification counts
│   │
│   ├── hooks/                       # Custom React Hooks
│   │   ├── useAuth.ts               # Hook to access AuthContext
│   │   ├── useDebounce.ts           # Debounce utility for search inputs
│   │   ├── useProperties.ts         # Query hook for public property discovery
│   │   ├── useMyListings.ts         # Query hook for host properties
│   │   ├── usePropertyDetails.ts    # Single property fetch with address privacy
│   │   ├── useViewingRequests.ts    # Tenant & host viewing request queries and mutations
│   │   ├── useFavourites.ts         # Add/remove favourite hooks with optimistic updates
│   │   ├── useNotifications.ts      # Notification list, read mutations, and badges
│   │   └── useImageUpload.ts        # Multipart image selection, compression, and upload
│   │
│   ├── services/                    # API and Infrastructure Services
│   │   ├── api/
│   │   │   ├── apiClient.ts         # Centralized Axios/fetch client with interceptors
│   │   │   ├── auth.service.ts      # Auth endpoints (login, register, refresh, reset)
│   │   │   ├── property.service.ts  # Property endpoints (CRUD, submit, moderate, staged)
│   │   │   ├── viewing.service.ts   # Viewing request endpoints (create, status, cancel)
│   │   │   ├── favourite.service.ts # Favourite endpoints (add, list, delete)
│   │   │   ├── notification.service.ts # Notification endpoints (list, read-all, read)
│   │   │   ├── dashboard.service.ts # Dashboard statistics endpoints
│   │   │   ├── admin.service.ts     # User management & report moderation endpoints
│   │   │   └── report.service.ts    # Fraud & spam reporting endpoints
│   │   │
│   │   └── storage/
│   │       └── secureStore.ts       # SecureStore wrapper for JWT access & refresh tokens
│   │
│   ├── theme/                       # Visual Tokens (.agents/rules/design-system.md)
│   │   ├── colors.ts                # Forest green, warm sand, cream, charcoal, status colors
│   │   ├── typography.ts            # Plus Jakarta Sans scale (display -> caption)
│   │   ├── spacing.ts               # 8px grid spacing tokens (xs -> 6xl)
│   │   ├── radius.ts                # Border radius tokens (card: 20px, button: 14px, input: 12px)
│   │   ├── shadows.ts               # Elevation and soft shadow definitions
│   │   └── index.ts                 # Aggregated theme object export
│   │
│   ├── types/                       # Shared TypeScript Interfaces & DTOs
│   │   ├── auth.types.ts            # User, Role, TokenResponse, AuthState
│   │   ├── property.types.ts        # PublicProperty, PrivateProperty, PropertyStatus, ImageDto
│   │   ├── viewing.types.ts         # ViewingRequest, ViewingStatus, BookingPayload
│   │   ├── notification.types.ts    # NotificationDto, NotificationType
│   │   ├── dashboard.types.ts       # HostStats, TenantStats, AdminStats
│   │   ├── report.types.ts          # ReportDto, ReportReason, ReportStatus
│   │   └── api.types.ts             # ApiResponse<T>, PaginatedResponse<T>, ApiError
│   │
│   ├── utils/                       # Shared Utility Functions
│   │   ├── currency.ts              # Nigerian Naira (NGN) formatting with ₦ symbol
│   │   ├── date.ts                  # Date formatting, relative time ("2 hours ago")
│   │   ├── errors.ts                # Safe error parser for API error responses
│   │   ├── image.ts                 # Aspect ratio calculation and size validator
│   │   └── validation.ts            # Common Zod validation rules
│   │
│   └── validation/                  # Client-side Form Validation Schemas (Zod)
│       ├── auth.schemas.ts          # Login, Register, Password Reset schemas
│       ├── property.schemas.ts      # Listing creation & edit schemas
│       ├── viewing.schemas.ts       # Inspection booking schema
│       └── report.schemas.ts        # Flag report schema
│
├── App.tsx                          # Alternative entry point (or entry delegating to expo-router)
├── app.json                         # Expo configuration (bundle ID, permissions, scheme)
├── babel.config.js                  # Babel configuration for Expo Router & absolute imports
└── tsconfig.json                    # TypeScript strict mode configuration
```

---

## 3. Expo Router Navigation Architecture

The navigation model uses Expo Router v3 with file-based routing. The tree is partitioned into isolated route groups protected by a central **Navigation Guard** inside `app/_layout.tsx`.

### 3.1 Route Hierarchy Diagram

```mermaid
flowchart TD
    Root["Root Layout (app/_layout.tsx)"] --> Gatekeeper["Route Gatekeeper (app/index.tsx)"]
    
    Gatekeeper --> |Unauthenticated| AuthStack["(auth) Stack"]
    AuthStack --> Welcome["welcome.tsx"]
    AuthStack --> Login["login.tsx"]
    AuthStack --> Register["register.tsx"]
    AuthStack --> ForgotPassword["forgot-password.tsx"]
    AuthStack --> ResetPassword["reset-password.tsx"]

    Gatekeeper --> |Role == TENANT| TenantTabs["(tenant) Tabs"]
    TenantTabs --> THome["Home (index.tsx)"]
    TenantTabs --> TSearch["Search & Discover (search.tsx)"]
    TenantTabs --> TSaved["Saved Listings (saved.tsx)"]
    TenantTabs --> TRequests["My Requests (requests.tsx)"]
    TenantTabs --> TProfile["Profile (profile.tsx)"]

    Gatekeeper --> |Role == LANDLORD / AGENT| HostTabs["(landlord) Tabs"]
    HostTabs --> HDashboard["Dashboard (index.tsx)"]
    HostTabs --> HListings["My Listings (listings.tsx)"]
    HostTabs --> HRequests["Inbound Requests (requests.tsx)"]
    HostTabs --> HProfile["Host Profile (profile.tsx)"]

    Gatekeeper --> |Role == ADMIN| AdminStack["(admin) Stack"]
    AdminStack --> ADashboard["Platform Dashboard (index.tsx)"]
    AdminStack --> AModeration["Moderation Queue (moderation/index.tsx)"]
    AdminStack --> AReports["Fraud Reports (reports/index.tsx)"]
    AdminStack --> AUsers["User Directory (users/index.tsx)"]

    TenantTabs -.-> Modals["Shared Overlays (modals/)"]
    HostTabs -.-> Modals
    AdminStack -.-> Modals
    Modals --> ReportListing["report-listing.tsx"]
    Modals --> ContactHost["contact-host.tsx"]
    Modals --> FilterSheet["filter-sheet.tsx"]
```

### 3.2 Concrete Route Protection Strategy (Multi-Layered Layout Guards)

Expo Router v3 routes are protected through a reactive, multi-layered architecture combining **`AuthContext` state**, a **Root Layout Guard hook (`useProtectedRoute`)**, and **Group-Level Boundary Layouts**. This eliminates unhandled edge cases and avoids relying on unverified global middleware.

```mermaid
flowchart TD
    AppStart["App Launch"] --> CheckStorage["Read SecureStore (Tokens)"]
    CheckStorage --> BootstrapState{"Tokens Exist?"}
    
    BootstrapState -->|No| SetUnauth["Set user=null, isLoading=false"]
    BootstrapState -->|Yes| FetchMe["GET /api/v1/auth/me"]
    FetchMe -->|200 OK| SetAuth["Set user=UserDto, isLoading=false"]
    FetchMe -->|401/Suspended| ClearTokens["Clear Tokens & Set user=null, isLoading=false"]

    SetUnauth --> RootGuard["useProtectedRoute() Hook"]
    SetAuth --> RootGuard
    ClearTokens --> RootGuard

    subgraph Root Layout & Guard Lifecycle
        RootGuard --> LoadingCheck{"isLoading == true?"}
        LoadingCheck -->|Yes| ShowSplash["Render <AppSplashScreen /> (Block Child Stacks)"]
        
        LoadingCheck -->|No| SuspendedCheck{"user.isSuspended == true?"}
        SuspendedCheck -->|Yes| RouteSuspended["router.replace('/(auth)/suspended')"]
        
        SuspendedCheck -->|No| AuthCheck{"user != null?"}
        AuthCheck -->|No (Unauthenticated)| CheckAuthSegment{"Current segment == '(auth)'?"}
        CheckAuthSegment -->|No| RouteLogin["router.replace('/(auth)/welcome')"]
        CheckAuthSegment -->|Yes| RenderAuthStack["Mount <Stack.Screen name='(auth)' />"]

        AuthCheck -->|Yes (Authenticated)| CheckInAuth{"Current segment == '(auth)'?"}
        CheckInAuth -->|Yes| RouteHome["Redirect to Authorized Role Root"]
        CheckInAuth -->|No| RoleIsolation{"Role matches active segment?"}
        RoleIsolation -->|Mismatch| RouteRoleHome["Redirect to Authorized Role Root"]
        RoleIsolation -->|Match| MountGroup["Mount Authorized Group Navigator"]
    end

    subgraph Defense-in-Depth Group Boundary
        MountGroup --> GroupLayout["(tenant) / (landlord) / (admin) _layout.tsx"]
        GroupLayout --> AssertRole{"Assert Role in Group Layout"}
        AssertRole -->|Valid| RenderGroupScreens["Render Target Screens"]
        AssertRole -->|Invalid| HardRedirect["<Redirect href='/(auth)/login' />"]
    end
```

#### 3.2.1 The 8 Handled Navigation Lifecycle States:

1. **Initial Authentication Loading (No FOUC):**
   - While `isLoading === true` (checking `expo-secure-store` and verifying credentials via `GET /api/v1/auth/me`), `app/_layout.tsx` returns a dedicated `<AppSplashScreen />`.
   - Child screens, navigators, and slots are **not mounted** until the authentication state is settled. This completely eliminates flash of unauthenticated or unauthorized content (FOUC).
2. **Unauthenticated Users:**
   - If `!user && !isLoading`, any attempt to access `(tenant)`, `(landlord)`, `(admin)`, or modal screens triggers an immediate replace to `/(auth)/welcome` (or `/(auth)/login`).
3. **Authenticated Users:**
   - If `user != null && !user.isSuspended`, any attempt to visit the `(auth)` group (e.g. hitting login or register) automatically replaces navigation to their role's authorized landing group:
     - `TENANT` $\rightarrow$ `/(tenant)/(tabs)`
     - `LANDLORD` / `AGENT` $\rightarrow$ `/(landlord)/(tabs)`
     - `ADMIN` $\rightarrow$ `/(admin)`
4. **Role Enforcement (`TENANT`, `LANDLORD`, `AGENT`, `ADMIN`):**
   - Tenants attempting to navigate to `/(landlord)` or `/(admin)` routes are intercepted and redirected to `/(tenant)/(tabs)`.
   - Landlords and Agents attempting to navigate to `/(tenant)` or `/(admin)` routes are redirected to `/(landlord)/(tabs)`.
   - Platform Administrators attempting to navigate to user tabs are directed to the administrative control panel `/(admin)`.
5. **Suspended Accounts:**
   - If `user.isSuspended === true`, the guard immediately blocks all operational groups and redirects to `/(auth)/suspended`.
   - The suspended screen displays a clear explanation with support contact instructions and an unauthenticated Logout action that wipes tokens.
6. **Expired Sessions & Token Reuse Revocation:**
   - When the centralized Axios response interceptor encounters a `401 Unauthorized` where refresh fails (or receives `ACCOUNT_SUSPENDED`), it calls `authService.clearSession()`.
   - This purges `expo-secure-store` and sets `user = null` in `AuthContext`.
   - The reactive hook detects `!user` and immediately navigates to `/(auth)/login`.
7. **Explicit User Logout:**
   - Triggering `logout()` invokes `POST /api/v1/auth/logout`, purges `expo-secure-store`, and resets context state.
   - The reactive hook transitions the view cleanly to `/(auth)/welcome`.
8. **Real-Time Role Changes:**
   - When a user's role is updated in the database and fetched via `GET /api/v1/auth/me`, `AuthContext` receives the updated `user.role`.
   - The reactive hook re-evaluates the active route segment against the updated role, automatically routing the user to their new authorized domain root.

#### 3.2.2 Root Layout Implementation (`app/_layout.tsx`)

```typescript
import React, { useEffect } from 'react';
import { Stack, useRouter, useSegments } from 'expo-router';
import { useAuth, AuthProvider } from '../src/context/AuthContext';
import { AppSplashScreen } from '../src/components/ui/AppSplashScreen';

function RootNavigationGuard() {
  const { user, isLoading } = useAuth();
  const segments = useSegments();
  const router = useRouter();

  useEffect(() => {
    if (isLoading) return;

    const currentGroup = segments[0] as string | undefined;
    const inAuthGroup = currentGroup === '(auth)';
    const inTenantGroup = currentGroup === '(tenant)';
    const inLandlordGroup = currentGroup === '(landlord)';
    const inAdminGroup = currentGroup === '(admin)';

    if (!user) {
      // 1. Unauthenticated -> Redirect to welcome/login if attempting to access protected routes
      if (!inAuthGroup) {
        router.replace('/(auth)/welcome');
      }
    } else if (user.isSuspended) {
      // 2. Suspended Account -> Force to suspended screen
      if (segments[1] !== 'suspended') {
        router.replace('/(auth)/suspended');
      }
    } else {
      // 3. Authenticated -> Prevent visiting auth screens
      const role = user.role;
      if (inAuthGroup && segments[1] !== 'reset-password') {
        if (role === 'TENANT') {
          router.replace('/(tenant)/(tabs)');
        } else if (role === 'LANDLORD' || role === 'AGENT') {
          router.replace('/(landlord)/(tabs)');
        } else if (role === 'ADMIN') {
          router.replace('/(admin)');
        }
      } else {
        // 4. Role Isolation Enforcement
        if (role === 'TENANT' && (inLandlordGroup || inAdminGroup)) {
          router.replace('/(tenant)/(tabs)');
        } else if ((role === 'LANDLORD' || role === 'AGENT') && (inTenantGroup || inAdminGroup)) {
          router.replace('/(landlord)/(tabs)');
        } else if (role === 'ADMIN' && (inTenantGroup || inLandlordGroup)) {
          router.replace('/(admin)');
        }
      }
    }
  }, [user, isLoading, segments]);

  if (isLoading) {
    return <AppSplashScreen />;
  }

  return (
    <Stack screenOptions={{ headerShown: false }}>
      <Stack.Screen name="(auth)" />
      <Stack.Screen name="(tenant)" />
      <Stack.Screen name="(landlord)" />
      <Stack.Screen name="(admin)" />
      <Stack.Screen name="modals" options={{ presentation: 'modal' }} />
    </Stack>
  );
}

export default function RootLayout() {
  return (
    <AuthProvider>
      <RootNavigationGuard />
    </AuthProvider>
  );
}
```

#### 3.2.3 Defense-in-Depth Group Layouts

As defense-in-depth, each protected route group layout asserts role requirements directly:

```typescript
// app/(admin)/_layout.tsx
import React from 'react';
import { Redirect, Stack } from 'expo-router';
import { useAuth } from '../../src/context/AuthContext';
import { LoadingSkeleton } from '../../src/components/ui/LoadingSkeleton';

export default function AdminLayout() {
  const { user, isLoading } = useAuth();

  if (isLoading) return <LoadingSkeleton />;
  if (!user || user.role !== 'ADMIN') {
    return <Redirect href="/(auth)/login" />;
  }

  return <Stack screenOptions={{ headerShown: false }} />;
}
```

---

## 4. Authentication & Session Management

The mobile client integrates with the verified backend authentication lifecycle.

### 4.1 Token Storage Security
- **Access Token:** Stored in memory (React State) for quick access and backed by `expo-secure-store`.
- **Refresh Token:** Stored exclusively in hardware-backed `expo-secure-store` with Keychain accessibility options (`AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY` on iOS; KeyStore encrypted on Android).
- **Prohibited:** Tokens are **never** stored in `AsyncStorage`, Redux persist without encryption, or ordinary filesystem locations.

### 4.2 Non-Blocking Token Rotation & Concurrent Lock
The backend requires rotating refresh tokens. Submitting multiple requests simultaneously must not cause concurrent refresh calls, which would trigger the backend's token reuse detector.

```typescript
// services/api/apiClient.ts
class TokenRefreshManager {
  private isRefreshing = false;
  private refreshPromise: Promise<string> | null = null;

  async getValidToken(): Promise<string> {
    if (this.isRefreshing && this.refreshPromise) {
      return this.refreshPromise;
    }

    this.isRefreshing = true;
    this.refreshPromise = (async () => {
      try {
        const storedRefreshToken = await secureStore.getRefreshToken();
        if (!storedRefreshToken) {
          throw new Error('NO_REFRESH_TOKEN');
        }

        const response = await axios.post(`${API_BASE_URL}/api/v1/auth/refresh`, {
          refreshToken: storedRefreshToken,
        });

        const { accessToken, refreshToken: newRefreshToken } = response.data.data;

        await secureStore.setTokens(accessToken, newRefreshToken);
        return accessToken;
      } catch (error) {
        // Refresh failed or reuse detected — purge session immediately
        await secureStore.clearTokens();
        authEventEmitter.emit('SESSION_EXPIRED');
        throw error;
      } finally {
        this.isRefreshing = false;
        this.refreshPromise = null;
      }
    })();

    return this.refreshPromise;
  }
}
```

### 4.3 Account Suspension & Token Invalidation
When an account is suspended by an administrator or tokens are invalidated, the backend responds with `401 Unauthorized` (`ACCOUNT_SUSPENDED` or `TOKEN_REVOKED`).
The API client interceptor intercepts this error:
1. Clears stored tokens from `expo-secure-store`.
2. Resets `AuthContext` state.
3. Emits `SESSION_EXPIRED` with an explicit reason (`Your account has been suspended. Please contact support.`).
4. Root Navigation Guard instantly redirects to `/(auth)/login`.

### 4.4 Password Reset Integration
The password reset flow strictly follows backend rules:
1. User enters email in `(auth)/forgot-password.tsx` $\rightarrow$ `POST /api/v1/auth/forgot-password`.
2. Generic success message displayed: *"If that email address is associated with an account, instructions have been sent."*
3. The password reset link in the email directs the user to `/(auth)/reset-password.tsx?token=<rawToken>`.
4. The client extracts the token strictly from query parameters (never manual entry), validates the new password, and submits `{ token, newPassword }` to `POST /api/v1/auth/reset-password`.
5. Upon success, the client purges any transient state, displays a success dialog, and navigates to `/(auth)/login.tsx`.

---

## 5. Centralized API Integration Architecture

All HTTP communications route through a unified, typed API client using Axios.

### 5.1 Request Correlation & Tracing
Every outbound HTTP request generated by the client includes a unique correlation header:
$$\text{X-Request-Id: req\_} + \text{randomUUID()}$$
This correlation ID is captured in backend structured logs, enabling end-to-end tracing across mobile user sessions.

### 5.2 Error Normalization & Envelopes
The client normalizes all backend responses and errors into predictable TypeScript structures:

```typescript
// types/api.types.ts
export interface ApiSuccessResponse<T> {
  success: true;
  data: T;
  meta?: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
    hasNextPage: boolean;
    hasPrevPage: boolean;
  };
}

export interface ApiErrorResponse {
  success: false;
  error: {
    code: string;
    message: string;
    details?: unknown;
  };
}
```

### 5.3 Error Classifier
The error parser maps HTTP status codes and error codes to user-friendly messages:
- `400 Bad Request`: Form input validation error (mapped to React Hook Form field errors).
- `401 Unauthorized`: Session expired or invalid credentials. Triggers automatic refresh or logout.
- `403 Forbidden`: Insufficient permissions or account suspended.
- `404 Not Found`: Listing or entity no longer exists.
- `409 Conflict`: Concurrency version conflict or listing in terminal archived status. Prompts user to refresh.
- `429 Too Many Requests`: Rate limit exceeded. Informs user of the countdown window.
- `500 Server Error`: Generic safe message: *"An unexpected server error occurred. Please try again later."*

---

## 6. Role-Based User Experiences

The application dynamically tailors UI views based on the user's role:

| Feature / Action | `TENANT` | `LANDLORD` / `AGENT` | `ADMIN` |
| :--- | :---: | :---: | :---: |
| Browse & Search Public Listings | ✅ | ✅ | ✅ |
| Save / Favourite Listings | ✅ | ❌ | ❌ |
| Book Property Viewings | ✅ | ❌ | ❌ |
| View Exact Property Address | If Accepted | If Owner | ✅ |
| Access Host Contact Details | If Published | If Owner | ✅ |
| Create Property Listing | ❌ | ✅ (Draft) | ✅ (Published) |
| Upload Live Gallery Images | ❌ | ✅ (Drafts only) | ✅ |
| Upload Staged Property Images | ❌ | ✅ (Published) | ❌ |
| Submit Listing for Moderation | ❌ | ✅ | ❌ |
| Operational Status (Rented/Unavailable) | ❌ | ✅ (Owned) | ✅ |
| Inbound Viewing Requests Management | ❌ | ✅ (Owned) | ✅ |
| Host Portfolio Dashboard | ❌ | ✅ | ✅ |
| Listing Moderation Queue | ❌ | ❌ | ✅ |
| Suspend / Unsuspend Accounts | ❌ | ❌ | ✅ |
| Moderate Fraud & Abuse Reports | ❌ | ❌ | ✅ |
| Submit Abuse Report | ✅ | ✅ | ✅ |

---

## 7. Mandatory 4-State UI & Component Contracts

Every data-dependent view adheres to the mandatory 4 UI states:

```mermaid
stateDiagram-v2
    [*] --> Loading : Mount / Fetch Triggered
    Loading --> Success : 200 OK (Data Array > 0)
    Loading --> Empty : 200 OK (Data Array == 0)
    Loading --> Error : Network Failure / 4xx / 5xx
    
    Empty --> Loading : Refetch / Action Clicked
    Error --> Loading : Retry Clicked
    Success --> Loading : Pull-to-Refresh / Filter Changed
```

### 7.1 State Component Implementations:
1. **Loading State:** `LoadingSkeleton.tsx` renders animated shimmering placeholders mimicking property cards, listing rows, or detail hero headers. Buttons show an embedded activity spinner and disable touch events.
2. **Success State:** High-performance list rendering via `FlashList` or optimized `FlatList` with `keyExtractor={(item) => item.id}`, `onEndReached` for infinite scrolling, and `refreshControl` for pull-to-refresh.
3. **Empty State:** `EmptyState.tsx` displays:
   - Descriptive SVG illustration.
   - Headline (e.g., *"No Saved Properties Yet"*).
   - Guidance message (e.g., *"Tap the heart icon on any listing to save it for later."*).
   - Primary action button (e.g., *"Explore Properties"*).
4. **Error State:** `ErrorState.tsx` displays:
   - Contextual error icon.
   - Clean, non-technical explanation (e.g., *"Unable to load properties. Please check your internet connection."*).
   - Prominent *"Try Again"* retry button.

---

## 8. Design System Implementation

Defined according to `.agents/rules/design-system.md`:

### 8.1 Color Palette (`src/theme/colors.ts`)
- **Primary Brand:**
  - `forestGreen`: `#315C4A` (Primary buttons, active tab icons, emphasis)
  - `sageGreen`: `#6F927F` (Secondary icons, supporting highlights)
  - `lightSage`: `#E8F0EB` (Active chip background, subtle badge fills)
- **Warm Accents:**
  - `warmSand`: `#E8DCC8` (Category surfaces, warm neutral sections)
  - `softTerracotta`: `#C98268` (Active heart icons, special badges)
  - `lightTerracotta`: `#F5E7E1` (Favourite button fill, warm banners)
- **Surfaces & Neutrals:**
  - `cream`: `#FAF9F6` (Application background surface)
  - `white`: `#FFFFFF` (Card surfaces, input fills, modal sheets)
  - `charcoal`: `#26302C` (Primary typography and high-contrast headings)
  - `mutedText`: `#68736E` (Secondary typography, labels, metadata)
  - `border`: `#E2E6E2` (Dividers, card outlines, input borders)
- **Status Indicators:**
  - `success`: `#4E8065` (Available, Accepted, Verified)
  - `warning`: `#C48A3A` (Pending Review, Pending Inspection)
  - `error`: `#B85C5C` (Form errors, Rejected, Unavailable)
  - `info`: `#5B7C92` (Informational alerts, system notices)

### 8.2 Typography Scale (`src/theme/typography.ts`)
Font Family: **Plus Jakarta Sans** (with native platform sans-serif fallback).
- `display`: 32px / 40px, Bold (700)
- `h1`: 28px / 36px, Bold (700)
- `h2`: 24px / 32px, Bold (700)
- `h3`: 20px / 28px, SemiBold (600)
- `bodyLarge`: 16px / 24px, Regular (400)
- `body`: 14px / 21px, Regular (400)
- `button`: 14px / 20px, SemiBold (600)
- `caption`: 12px / 18px, Medium (500)
- `label`: 12px / 18px, SemiBold (600)

### 8.3 Border Radii & Dimensions (`src/theme/radius.ts`)
- `card`: **20px** (Strict invariant for Property Cards)
- `button`: **14px** (Standard interactive buttons)
- `input`: **12px** (Text inputs & dropdowns)
- `sm`: **8px** (Status badges, tags)
- `pill`: **999px** (Filter chips, category pills, avatars)

---

## 9. Security, Privacy & Map Integration Architecture

### 9.1 Address Privacy & Coordinate Fuzzing
Public property listings in Nigeria carry physical security and privacy risks. The mobile app strictly enforces address privacy matching backend Prisma models and DTO contracts:
- **Public & Unauthenticated Discovery:** Property cards and search results display **only** `displayAddress` (e.g., *"Admiralty Way, Lekki Phase 1"*, *"Victoria Island, Lagos"*), `neighborhood`, `city`, and `state`.
- **Fuzzed Public Coordinates:** Public listing DTOs (`PublicPropertyDto`) expose `approxLatitude: number | null` and `approxLongitude: number | null`. These coordinates are deliberately fuzzed by the backend to obscure exact building locations.
- **Exact Address Gating:** Exact street numbers, flat numbers, and pinpoint coordinates (`exactAddress: string`, `exactLatitude: number | null`, `exactLongitude: number | null`) are rendered **only** when returned by the backend in `PrivatePropertyDto`. Access is strictly granted solely to the property owner, platform administrators, or a tenant with an `ACCEPTED` viewing request.

### 9.2 Decoupled Map Integration Architecture
Map integration is deliberately decoupled from the application foundation to avoid blocking early development with native configuration:
1. **Foundation Independence (Slices 1 & 2):**
   - Slices 1 (Foundation, Theme & Navigation Shell) and Slice 2 (Authentication & Session) require **zero map dependencies** and **no map API keys**.
2. **Abstracted Map Component in Discovery (Slice 3 Milestone A):**
   - In Slice 3 (Discovery & Details), public listing search and property detail views render location information using clean textual address badges (`displayAddress`, `neighborhood`, `city`, `state`).
   - The UI includes an abstracted `<PropertyLocationMap />` component that initially renders a stylized static map snapshot or coordinates placeholder card with the fuzzed neighborhood radius. This works out-of-the-box in Expo Go and web simulators without requiring native SDK setup or production Google Maps API keys.
3. **Exact Point of Native Map Configuration (Slice 3 Milestone B / Native Builds):**
   - Full interactive map views (`react-native-maps`), featuring translucent fuzzy radius circles and interactive gesture controls, become necessary only during native build configuration (prebuild / EAS Build / Xcode & Android Studio native testing).
   - At that milestone, `GOOGLE_MAPS_API_KEY` is configured in `app.json` for Android and Apple Maps/Google Maps for iOS. Mock coordinates and the abstracted fallback component ensure that developers and automated tests never depend on live map API keys during local unit or integration test runs.

### 9.3 Host Contact Gating
- Direct host telephone numbers and email addresses are hidden on public listings.
- Tenants can contact hosts through the in-app message inquiry endpoint (`POST /properties/:id/contact`) or receive contact information after their viewing request is approved.

### 9.4 Mobile Password-Reset Architecture
The mobile client complies strictly with backend password-reset security rules (`AUDIT-SEC-P2-04`, `AUDIT-SEC-P2-05`):
1. **Universal Links & App Links Routing:**
   - Production HTTPS links (`https://houserental.app/reset-password?token=XYZ`) generated by the backend and sent via Resend are intercepted by iOS Universal Links and Android App Links, opening directly to `app/(auth)/reset-password.tsx`.
   - The query string contains **only** the `token` parameter. No user email, user ID, or PII is ever embedded in the URL.
2. **Web Fallback Handling:**
   - If the user opens the reset email on a desktop browser, or on a mobile device where the application is not yet installed, the HTTPS link resolves to a secure, responsive web fallback page (`https://houserental.app/reset-password`).
   - The user can securely reset their password directly on the web or view App Store / Google Play download links, preventing account lockout.
3. **Client-Side Validation Only (No Client Argon2id):**
   - The reset screen validates password strength (min 8 chars, 1 uppercase, 1 lowercase, 1 number, 1 special character) and matching confirmation locally via Zod.
   - **The mobile client does NOT run Argon2id.** Argon2id password hashing is performed exclusively on the server by the backend service.
4. **Token Memory Disposal & Stack Cleanup:**
   - The token is extracted via `useLocalSearchParams<{ token?: string }>()`, held in local component memory, and never displayed on screen, never logged, and never written to persistent storage.
   - Upon successful submission (`POST /api/v1/auth/reset-password`), the token is set to `null` and the view transitions via `router.replace('/(auth)/login')`, wiping the reset screen and query parameter from the active navigation stack.

### 9.5 Client Logging & Production Hardening
- Console logs in mobile debug mode strictly mask passwords, access tokens, and refresh tokens using a client-side sanitizer.
- In production builds (`__DEV__ === false`), console logs are stripped via Babel plugin `transform-remove-console`.

---

## 10. Image Upload Integration (FR-14 Protocol)

The mobile upload pipeline complies with backend FR-14 storage contracts:

1. **Selection & Client Compression:**
   - `expo-image-picker` allows selection from photo library or camera.
   - Client validates file format (`image/jpeg`, `image/png`, `image/webp`).
   - Images exceeding 5MB are rejected before network transmission.
2. **Multipart Network Protocol:**
   - Image files are dispatched using `FormData` with key `image`.
   - Dedicated `uploadRateLimiter` headers are monitored (`X-RateLimit-Remaining`).
3. **Draft Listings vs Published Listings:**
   - **Draft Property:** Photos uploaded directly to `POST /properties/:id/images`. The image enters the live gallery immediately.
   - **Published Property (Staged Edits):** Photos uploaded to `POST /properties/:id/images/stage`. The image is saved to `StagedPropertyImage` and is only applied to the live listing after administrative review.
4. **Cover Image Selection:**
   - Hosts can designate a cover photo via `PATCH /properties/:id/images/:imageId/cover`.
   - The UI enforces that published listings retain at least one photograph.

---

## 11. Testing & Quality Assurance Strategy

The mobile application quality strategy comprises four automated testing layers:

```text
               /\
              /  \
             / E2E\          Maestro / Detox User Flows
            /------\
           / Integr \        React Native Testing Library + MSW
          /----------\
         / Component  \      Snapshot & Interaction Tests
        /--------------\
       /   Unit Tests   \    Jest (Formatters, Hooks, Zod Schemas, Interceptors)
      /------------------\
```

1. **Unit Testing:**
   - Formatting utilities (Currency ₦, Dates, Address formatters).
   - Zod validation schemas (Login, Register, Booking, Listing creation).
   - Token refresh manager & interceptor error handling.
2. **Component Testing:**
   - 4-state visual verification (Loading, Success, Empty, Error).
   - Form submission disabled state and error presentation.
   - Property card and price presentation formatting.
3. **Integration & Navigation Testing:**
   - Role switching and navigation guard redirects.
   - Login flow $\rightarrow$ SecureStore persistence $\rightarrow$ Root route transition.
   - Mock Service Worker (MSW) simulating backend REST API responses.
4. **Security Testing:**
   - Verification that tokens are written to `expo-secure-store` and never `AsyncStorage`.
   - Verification that exact address is absent from public listing cards.
