# House Rental — Frontend API Integration Specification

**Role:** Senior React Native Architect, Mobile Security Engineer & Technical Lead  
**Project:** House Rental  
**Phase:** Frontend — Architecture & Integration Design  
**Status:** ARCHITECTURE DESIGN  
**Date:** November 23, 2026  

---

## 1. Overview & Base Configuration

This specification defines the complete client-to-backend communication architecture for the House Rental mobile application. Every API interaction is strictly mapped to verified backend routes implemented in `backend/src/`.

### 1.1 Environment Configuration
The API client base URL is configured through Expo's environment variable system (`mobile/.env` or build profiles):

```text
# Development (Local Machine / LAN IP for Physical Devices)
EXPO_PUBLIC_API_URL="http://192.168.1.100:5000"

# Staging Environment
# EXPO_PUBLIC_API_URL="https://staging-api.houserental.ng"

# Production Environment
# EXPO_PUBLIC_API_URL="https://api.houserental.ng"
```

### 1.2 Global Request Headers
Every outbound HTTP request initiated by the mobile client includes:
- `Content-Type: application/json` (or `multipart/form-data` for uploads)
- `Accept: application/json`
- `X-Request-Id: req_<uuid>` (Unique correlation ID generated per request)
- `Authorization: Bearer <accessToken>` (Attached automatically for protected routes)

### 1.3 Uniform Response Structures
The backend returns standardized response envelopes:

```typescript
// Successful Response
export interface ApiResponse<T> {
  success: true;
  data: T;
  meta?: PaginationMeta;
}

// Pagination Metadata
export interface PaginationMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
  hasNextPage: boolean;
  hasPrevPage: boolean;
}

// Standard Error Response
export interface ApiErrorResponse {
  success: false;
  error: {
    code: string;
    message: string;
    details?: unknown;
  };
}
```

---

## 2. API Client Architecture & Interceptors

The API client is implemented as a singleton Axios instance wrapped in typed service modules.

### 2.1 Request & Response Flow

```mermaid
sequenceDiagram
    participant UI as Screen / Hook
    participant Client as API Client (Axios)
    participant Store as expo-secure-store
    participant Backend as House Rental Backend

    UI->>Client: api.get('/properties')
    Client->>Client: Generate X-Request-Id (req_uuid)
    Client->>Store: Get accessToken
    Store-->>Client: Return token
    Client->>Backend: GET /api/v1/properties (Headers: Auth, X-Request-Id)
    
    alt 200 OK
        Backend-->>Client: 200 OK { success: true, data: [...] }
        Client-->>UI: Return data
    else 401 Unauthorized (Access Token Expired)
        Backend-->>Client: 401 Unauthorized (TOKEN_EXPIRED)
        Client->>Client: Acquire Token Refresh Mutex Lock
        Client->>Store: Get refreshToken
        Client->>Backend: POST /api/v1/auth/refresh { refreshToken }
        Backend-->>Client: 200 OK { accessToken, refreshToken }
        Client->>Store: Save new accessToken & refreshToken
        Client->>Client: Release Mutex Lock
        Client->>Backend: Re-issue original request with new accessToken
        Backend-->>Client: 200 OK
        Client-->>UI: Return data
    else 401 Unauthorized (Refresh Failed / Reuse Detected)
        Backend-->>Client: 401 Unauthorized (TOKEN_REVOKED)
        Client->>Store: Clear all stored tokens
        Client->>UI: Emit SESSION_EXPIRED -> Redirect to Login
    end
```

### 2.2 Token Refresh Concurrency Control
To prevent concurrent requests from triggering duplicate refresh attempts (which causes token family reuse revocation on the backend), the client implements a **Promise-based refresh queue**:

```typescript
// src/services/api/apiClient.ts
let isRefreshing = false;
let failedQueue: Array<{
  resolve: (token: string) => void;
  reject: (error: unknown) => void;
}> = [];

const processQueue = (error: unknown, token: string | null = null) => {
  failedQueue.forEach((prom) => {
    if (error) {
      prom.reject(error);
    } else {
      prom.resolve(token!);
    }
  });
  failedQueue = [];
};
```

---

## 3. Exhaustive Backend Endpoint Mapping Table

The following table documents 100% of the verified routes exposed by the backend (exactly **61 mounted endpoints**: 1 root service metadata route + 60 API routes under `/api/v1` across **9 domain route modules**), mapped to frontend screens:

| # | Domain / Feature | Method | Exact Endpoint URL | Auth | Role / Condition | Request Payload / Query | Response Data Shape | Mobile Screen / Hook |
| :---: | :--- | :---: | :--- | :---: | :--- | :--- | :--- | :--- |
| **DOMAIN 1: HEALTH & SYSTEM (2 endpoints)** |
| 1 | Root Service Metadata | `GET` | `/` | Public | None | None | `{ name, version, status, health }` | App Bootstrap / Diagnostic |
| 2 | Health Check | `GET` | `/api/v1/health` | Public | None | None | `{ status, database: { status } }` | Network Banner / Startup |
| **DOMAIN 2: AUTHENTICATION & SESSION (9 endpoints)** |
| 3 | Register User | `POST` | `/api/v1/auth/register` | Public | Rate-limited (15/15m) | `{ name, email, password, phone?, role?: 'TENANT'\|'LANDLORD'\|'AGENT' }` | `{ user, accessToken, refreshToken }` | `(auth)/register.tsx` |
| 4 | Login | `POST` | `/api/v1/auth/login` | Public | Rate-limited (15/15m) | `{ email, password }` | `{ user, accessToken, refreshToken }` | `(auth)/login.tsx` |
| 5 | Refresh Token | `POST` | `/api/v1/auth/refresh` | Public | Rate-limited (15/15m) | `{ refreshToken }` | `{ accessToken, refreshToken }` | `apiClient` Interceptor |
| 6 | Logout | `POST` | `/api/v1/auth/logout` | Optional | None | `{ refreshToken? }` | `{ success: true, message }` | Profile / `useAuth` |
| 7 | Forgot Password | `POST` | `/api/v1/auth/forgot-password` | Public | Rate-limited (5/60m) | `{ email }` | `{ success: true, message }` | `(auth)/forgot-password.tsx` |
| 8 | Reset Password | `POST` | `/api/v1/auth/reset-password` | Public | Rate-limited (5/60m) | `{ token, newPassword }` | `{ success: true, message }` | `(auth)/reset-password.tsx` |
| 9 | Get Current User | `GET` | `/api/v1/auth/me` | Bearer | All Roles | None | `{ user: UserDto }` | `useAuth` / Profile |
| 10 | Update Profile | `PATCH` | `/api/v1/auth/me` | Bearer | All Roles | `{ name?, phone?, avatarUrl? }` | `{ user: UserDto }` | Profile Edit Screen |
| 11 | Change Password | `POST` | `/api/v1/auth/change-password` | Bearer | All Roles (5/60m) | `{ currentPassword, newPassword }` | `{ success: true, message }` | Security Settings Screen |
| **DOMAIN 3: PROPERTIES, DISCOVERY & HOST MANAGEMENT (22 endpoints)** |
| 12 | Master Amenities | `GET` | `/api/v1/properties/amenities` | Public | None | None | `AmenityDto[]` | Filter Sheet / Form |
| 13 | Discover Properties | `GET` | `/api/v1/properties` | Public | Rate-limited (60/1m) | Query: `search, city, minPrice, maxPrice, propertyType, bedrooms, bathrooms, amenities, page, limit...` | `PublicPropertyDto[]` + `meta` | `(tenant)/search.tsx`, Home |
| 14 | Host Listings | `GET` | `/api/v1/properties/my-listings` | Bearer | `LANDLORD`, `AGENT`, `ADMIN` | Query: `page, limit, status, search, sort` | `PrivatePropertyDto[]` + `meta` | `(landlord)/listings.tsx` |
| 15 | Moderation Queue | `GET` | `/api/v1/properties/moderation-queue` | Bearer | `ADMIN` | Query: `page, limit, search, propertyType` | `PrivatePropertyDto[]` + `meta` | `(admin)/moderation/index.tsx` |
| 16 | Create Property | `POST` | `/api/v1/properties` | Bearer | `LANDLORD`, `AGENT`, `ADMIN` | Body: `CreatePropertyPayload` | `PropertyDto` | `property/create.tsx` |
| 17 | Submit for Review | `POST` | `/api/v1/properties/:id/submit` | Bearer | Owner / Admin | Params: `id` | `PropertyDto` (status: `PENDING_REVIEW`) | Host Listing Screen |
| 18 | Withdraw Submission | `POST` | `/api/v1/properties/:id/withdraw` | Bearer | Owner / Admin | Params: `id` | `PropertyDto` (status: `DRAFT`) | Host Listing Screen |
| 19 | Moderate Listing | `POST` | `/api/v1/properties/:id/moderate` | Bearer | `ADMIN` | Body: `{ decision: 'APPROVE'\|'REJECT', rejectionReason? }` | `PropertyDto` | `(admin)/moderation/[id].tsx` |
| 20 | Update Operational Status | `PATCH` | `/api/v1/properties/:id/status` | Bearer | Owner / Admin | Body: `{ status: 'PUBLISHED'\|'RENTED'\|'UNAVAILABLE' }` | `PropertyDto` | Host Listing Status Toggle |
| 21 | Submit Staged Edits | `POST` | `/api/v1/properties/:id/pending-edits` | Bearer | Owner (`LANDLORD`, `AGENT`) | Body: `{ changes: {...}, currentVersion: number }` | `PropertyDto` | `property/[id]/edit.tsx` |
| 22 | Withdraw Staged Edits | `POST` | `/api/v1/properties/:id/pending-edits/withdraw` | Bearer | Owner | Body: `{ currentVersion: number }` | `PropertyDto` | Host Listing Screen |
| 23 | Moderate Staged Edits | `POST` | `/api/v1/properties/:id/pending-edits/moderate` | Bearer | `ADMIN` | Body: `{ decision: 'APPROVE'\|'REJECT', rejectionReason? }` | `PropertyDto` | `(admin)/moderation/[id].tsx` |
| 24 | Upload Live Image | `POST` | `/api/v1/properties/:id/images` | Bearer | Owner / Admin (30/15m) | Multipart: `image`, `isCover?`, `displayOrder?` | `PropertyImageDto` | `property/[id]/photos.tsx` |
| 25 | Upload Staged Image | `POST` | `/api/v1/properties/:id/images/stage` | Bearer | Owner (`PUBLISHED` listings) | Multipart: `image` | `StagedPropertyImageDto` | `property/[id]/photos.tsx` |
| 26 | Upload Image (Alias) | `POST` | `/api/v1/properties/:id/images/upload` | Bearer | Owner / Admin (30/15m) | Multipart: `image`, `isCover?`, `displayOrder?` | `PropertyImageDto` | `property/[id]/photos.tsx` |
| 27 | Delete Image | `DELETE` | `/api/v1/properties/:id/images/:imageId` | Bearer | Owner / Admin | Params: `id, imageId` | `{ success: true, message }` | `property/[id]/photos.tsx` |
| 28 | Set Cover Image | `PATCH` | `/api/v1/properties/:id/images/:imageId/cover` | Bearer | Owner / Admin | Params: `id, imageId` | `PropertyImageDto` | `property/[id]/photos.tsx` |
| 29 | Get Host Contact | `GET` | `/api/v1/properties/:id/contact` | Bearer | `TENANT`, `ADMIN` | Params: `id` | `{ propertyId, host: { name, phone, email } }` | Contact Host Modal |
| 30 | Send Host Inquiry | `POST` | `/api/v1/properties/:id/contact` | Bearer | `TENANT`, `ADMIN` | Body: `{ message, moveInDate?, phone? }` | `{ success: true, message }` | Contact Host Modal |
| 31 | Property Details | `GET` | `/api/v1/properties/:id` | Optional | Privacy rules applied | Params: `id` | `PropertyDto` (exactAddress if owner/admin/accepted) | `property/[id].tsx` |
| 32 | Update Draft Listing | `PATCH` | `/api/v1/properties/:id` | Bearer | Owner / Admin (`DRAFT` / `REJECTED`) | Body: `UpdateDraftPayload` | `PropertyDto` | `property/[id]/edit.tsx` |
| 33 | Archive Property | `DELETE` | `/api/v1/properties/:id` | Bearer | Owner / Admin | Params: `id` | `{ success: true, message }` | Host Listing Options |
| **DOMAIN 4: VIEWING REQUESTS (9 endpoints)** |
| 34 | Create Viewing Request | `POST` | `/api/v1/viewing-requests` | Bearer | `TENANT` only | Body: `{ propertyId, requestedAt, message? }` | `ViewingRequestDto` | `booking/request.tsx` |
| 35 | Tenant Viewing Requests | `GET` | `/api/v1/viewing-requests/my-requests` | Bearer | `TENANT`, `ADMIN` | Query: `page, limit, status` | `ViewingRequestDto[]` + `meta` | `(tenant)/requests.tsx` |
| 36 | Host Inbound Requests | `GET` | `/api/v1/viewing-requests/inbound` | Bearer | `LANDLORD`, `AGENT`, `ADMIN` | Query: `page, limit, status` | `ViewingRequestDto[]` + `meta` | `(landlord)/requests.tsx` |
| 37 | Accept Viewing Request | `POST` | `/api/v1/viewing-requests/:id/accept` | Bearer | Host Owner / Admin | Body: `{ hostNotes? }` | `ViewingRequestDto` | Host Request Modal |
| 38 | Reject Viewing Request | `POST` | `/api/v1/viewing-requests/:id/reject` | Bearer | Host Owner / Admin | Body: `{ hostNotes? }` | `ViewingRequestDto` | Host Request Modal |
| 39 | Cancel Viewing Request | `POST` | `/api/v1/viewing-requests/:id/cancel` | Bearer | Tenant / Admin | Body: `{ cancellationReason? }` | `ViewingRequestDto` | Tenant Request Modal |
| 40 | Complete Viewing Inspection | `POST` | `/api/v1/viewing-requests/:id/complete` | Bearer | Host Owner / Admin | Body: `{ completionNotes? }` | `ViewingRequestDto` | Host Request Modal |
| 41 | Update Request Status | `PATCH` | `/api/v1/viewing-requests/:id/status` | Bearer | Tenant / Host / Admin | Body: `{ status, hostNotes?, cancellationReason?, completionNotes? }` | `ViewingRequestDto` | Viewing Status Actions |
| 42 | Viewing Request Details | `GET` | `/api/v1/viewing-requests/:id` | Bearer | Participant / Admin | Params: `id` (exactAddress if ACCEPTED) | `ViewingRequestDto` | Request Detail Screen |
| **DOMAIN 5: NOTIFICATIONS (7 endpoints)** |
| 43 | Unread Count Badge | `GET` | `/api/v1/notifications/unread-count` | Bearer | All Roles | None | `{ unreadCount: number }` | Tab Bar Badge / Header |
| 44 | Mark All as Read (PATCH)| `PATCH` | `/api/v1/notifications/read-all` | Bearer | All Roles | None | `{ success: true, message }` | "Mark All as Read" Button |
| 45 | Mark All as Read (POST) | `POST` | `/api/v1/notifications/read-all` | Bearer | All Roles | None | `{ success: true, message }` | Convenience Action |
| 46 | List Notifications | `GET` | `/api/v1/notifications` | Bearer | All Roles | Query: `page, limit, unreadOnly` | `NotificationDto[]` + `meta` | Notifications Center |
| 47 | Mark Single Notification Read | `PATCH` | `/api/v1/notifications/:id/read` | Bearer | All Roles | Params: `id` | `NotificationDto` | Notification Tap Action |
| 48 | Notification Details | `GET` | `/api/v1/notifications/:id` | Bearer | All Roles | Params: `id` | `NotificationDto` | Notification Tap Action |
| 49 | Delete Notification | `DELETE` | `/api/v1/notifications/:id` | Bearer | All Roles | Params: `id` | `{ success: true, message }` | Swipe-to-delete |
| **DOMAIN 6: FAVOURITES (3 endpoints)** |
| 50 | Save Favourite | `POST` | `/api/v1/favourites` | Bearer | `TENANT` only | Body: `{ propertyId: string }` | `{ success: true, data: FavouriteDto }` | Heart Icon Toggle |
| 51 | List Favourites | `GET` | `/api/v1/favourites` | Bearer | `TENANT` only | Query: `page, limit` | `FavouriteDto[]` + `meta` | `(tenant)/saved.tsx` |
| 52 | Remove Favourite | `DELETE` | `/api/v1/favourites/:propertyId` | Bearer | `TENANT` only | Params: `propertyId` | `{ success: true, message }` | Heart Icon Toggle |
| **DOMAIN 7: DASHBOARD & METRICS (1 endpoint)** |
| 53 | Host / Admin Dashboard | `GET` | `/api/v1/dashboard` | Bearer | `LANDLORD`, `AGENT`, `ADMIN` | Query: `startDate?, endDate?` | `{ properties: {...}, viewingRequests: {...} }` | `(landlord)/index.tsx` |
| **DOMAIN 8: ADMINISTRATOR OPERATIONS (4 endpoints)** |
| 54 | List Users Directory | `GET` | `/api/v1/admin/users` | Bearer | `ADMIN` only | Query: `page, limit, role, isSuspended, search` | `UserDto[]` + `meta` | `(admin)/users/index.tsx` |
| 55 | User Details & Listings | `GET` | `/api/v1/admin/users/:id` | Bearer | `ADMIN` only | Params: `id` | `{ user, propertySummary, properties }` | `(admin)/users/[id].tsx` |
| 56 | Suspend User Account | `POST` | `/api/v1/admin/users/:id/suspend` | Bearer | `ADMIN` only | Body: `{ reason: string }` | `{ success: true, message }` | Admin User Screen |
| 57 | Unsuspend User Account | `POST` | `/api/v1/admin/users/:id/unsuspend` | Bearer | `ADMIN` only | Params: `id` | `{ success: true, message }` | Admin User Screen |
| **DOMAIN 9: ABUSE & FRAUD REPORTING (4 endpoints)** |
| 58 | Submit Abuse Report | `POST` | `/api/v1/reports` | Bearer | All Roles (10/15m) | Body: `{ propertyId? XOR reportedUserId?, reason, description }` | `ReportDto` | `modals/report-listing.tsx` |
| 59 | Admin Reports Queue | `GET` | `/api/v1/admin/reports` | Bearer | `ADMIN` only | Query: `page, limit, status, reason` | `ReportDto[]` + `meta` | `(admin)/reports/index.tsx` |
| 60 | Admin Report Details | `GET` | `/api/v1/admin/reports/:id` | Bearer | `ADMIN` only | Params: `id` | `ReportDto` | `(admin)/reports/[id].tsx` |
| 61 | Moderate Abuse Report | `PATCH` | `/api/v1/admin/reports/:id` | Bearer | `ADMIN` only | Body: `{ status, resolutionNotes? }` | `ReportDto` | `(admin)/reports/[id].tsx` |

---

## 4. Key Request & Response DTO Specifications

### 4.1 Authentication DTOs
```typescript
export interface UserDto {
  id: string;
  name: string;
  email: string;
  phone: string | null;
  role: 'TENANT' | 'LANDLORD' | 'AGENT' | 'ADMIN';
  avatarUrl: string | null;
  isSuspended: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface AuthResponseData {
  user: UserDto;
  accessToken: string;
  refreshToken: string;
}

export interface ForgotPasswordPayload {
  email: string;
}

export interface ResetPasswordPayload {
  token: string;       // Extracted strictly from URL query parameter; never entered manually
  newPassword: string; // Plain password validated against complexity rules; backend hashes with Argon2id
}
```

### 4.2 Property DTOs
```typescript
export interface PublicPropertyDto {
  id: string;
  title: string;
  description: string;
  propertyType: 'APARTMENT' | 'HOUSE' | 'DUPLEX' | 'TERRACE' | 'STUDIO' | 'PENTHOUSE' | 'COMMERCIAL';
  rentalPeriod: 'YEARLY' | 'MONTHLY';
  price: number;
  displayAddress: string;
  neighborhood: string;
  city: string;
  state: string;
  approxLatitude: number | null;
  approxLongitude: number | null;
  bedrooms: number;
  bathrooms: number;
  toilets: number;
  isFurnished: boolean;
  isServiced: boolean;
  status: 'DRAFT' | 'PENDING_REVIEW' | 'PUBLISHED' | 'UNAVAILABLE' | 'RENTED' | 'REJECTED' | 'ARCHIVED';
  featured: boolean;
  verified: boolean;
  images: Array<{
    id: string;
    imageUrl: string;
    displayOrder: number;
    isCover: boolean;
  }>;
  amenities: Array<{
    id: string;
    name: string;
    icon: string | null;
  }>;
  owner: {
    id: string;
    name: string;
    avatarUrl: string | null;
  };
  createdAt: string;
  updatedAt: string;
}

export interface PrivatePropertyDto extends PublicPropertyDto {
  exactAddress: string;
  exactLatitude: number | null;
  exactLongitude: number | null;
  owner: {
    id: string;
    name: string;
    avatarUrl: string | null;
    phone: string | null;
    email: string | null;
  };
  pendingChanges?: Record<string, unknown> | null;
  reviewedById?: string | null;
  reviewedAt?: string | null;
  rejectionReason?: string | null;
  deletedAt?: string | null;
}
```

### 4.3 Viewing Request DTOs
```typescript
export interface ViewingRequestDto {
  id: string;
  propertyId: string;
  tenantId: string;
  requestedAt: string;
  message: string | null;
  status: 'PENDING' | 'ACCEPTED' | 'REJECTED' | 'CANCELLED' | 'COMPLETED';
  hostNotes: string | null;
  createdAt: string;
  updatedAt: string;
  property: {
    id: string;
    title: string;
    price: number;
    rentalPeriod: string;
    displayAddress: string;
    neighborhood: string;
    city: string;
    state: string;
    coverImage: string | null;
    exactAddress?: string; // Disclosed ONLY if status === 'ACCEPTED'
    exactLatitude?: number | null;
    exactLongitude?: number | null;
    owner?: {
      id: string;
      name: string;
      phone: string | null; // Disclosed ONLY if status === 'ACCEPTED'
      email: string | null; // Disclosed ONLY if status === 'ACCEPTED'
    };
  };
  tenant?: {
    id: string;
    name: string;
    avatarUrl: string | null;
    phone: string | null;
    email: string | null;
  };
}
```

---

## 5. Network Resilience, Timeouts & Error Handling

### 5.1 Timeout Thresholds
- Standard JSON requests: **15,000 ms** (15 seconds).
- Multipart Image Uploads: **30,000 ms** (30 seconds).

### 5.2 Network Error Classification
```typescript
export function parseApiError(error: unknown): {
  code: string;
  message: string;
  fieldErrors?: Record<string, string>;
} {
  if (axios.isAxiosError(error)) {
    if (!error.response) {
      return {
        code: 'NETWORK_ERROR',
        message: 'Unable to connect to House Rental. Please check your internet connection.',
      };
    }

    const data = error.response.data as ApiErrorResponse;
    const statusCode = error.response.status;

    if (statusCode === 429) {
      return {
        code: 'TOO_MANY_REQUESTS',
        message: data?.error?.message || 'Rate limit reached. Please wait a few moments before trying again.',
      };
    }

    if (data?.error?.code === 'VALIDATION_ERROR' && Array.isArray(data.error.details)) {
      const fieldErrors: Record<string, string> = {};
      data.error.details.forEach((d: any) => {
        if (d.field) fieldErrors[d.field] = d.message;
      });
      return {
        code: 'VALIDATION_ERROR',
        message: data.error.message || 'Please correct the highlighted fields.',
        fieldErrors,
      };
    }

    return {
      code: data?.error?.code || 'SERVER_ERROR',
      message: data?.error?.message || 'An error occurred while processing your request.',
    };
  }

  return {
    code: 'UNKNOWN_ERROR',
    message: 'An unexpected error occurred.',
  };
}
```
