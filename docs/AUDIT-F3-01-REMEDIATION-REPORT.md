# House Rental — AUDIT-F3-01 Targeted API Client Security Remediation Report

**Document Reference:** `docs/AUDIT-F3-01-REMEDIATION-REPORT.md`  
**Phase:** Frontend Security Remediation  
**Target Finding:** AUDIT-F3-01  
**Severity:** Medium  
**Status:** REMEDIATED — READY FOR INDEPENDENT VERIFICATION  
**Author:** Senior React Native Engineer & Mobile Authentication Security Engineer  
**Date:** November 23, 2026  

---

## 1. Executive Summary

During the Frontend Slice 3 independent verification audit, finding **AUDIT-F3-01** identified an authentication and session-stability defect in `mobile/src/services/api/apiClient.ts`. When an authenticated user browsed public property discovery screens with an expired access token, the mobile client attached the expired token to public endpoints configured with `requiresAuth: false`. The backend `optionalAuth` middleware correctly rejected the expired token with HTTP 401 Unauthorized. Because `requiresAuth: false` bypassed the token refresh mutex, the 401 response fell through to the unhandled 401 fallback handler, which invoked `notifySessionExpired()`, prematurely destroying the active user session while they were simply browsing public properties.

This remediation implements a resilient dual-mode authorization architecture:
1. **Mode A (Required Authentication):** Preserves the existing concurrency-safe token refresh mutex (`executeTokenRefresh`), retries once with the rotated access token, and terminates the session only if refresh token rotation genuinely fails.
2. **Mode B (Optional Authentication):** For public/guest endpoints supporting optional authentication (`requiresAuth: false`), any 401 received due to an expired or invalid token is trapped. Session termination is suppressed, stored credentials in hardware-backed secure storage remain untouched, and the request is automatically and transparently retried once anonymously without the `Authorization` header.

All 8 targeted automated regression test scenarios pass. All project quality gates (`typecheck`, `lint`, 13 automated test suites, Expo config, and dual-platform Hermes production exports for iOS and Android) pass with zero errors and zero warnings. Backend application code and databases remain strictly isolated and unchanged.

---

## 2. Defect Analysis & Root Cause

### 2.1 Backend Contract Architecture
The House Rental backend implements two distinct authentication middleware guards in `backend/src/middleware/auth.ts`:
- `authenticate`: Strictly requires a valid JWT Bearer access token. If missing or invalid/expired, returns HTTP 401.
- `optionalAuth`: Checks for the presence of an `Authorization: Bearer <token>` header.
  - If no header is provided: attaches `req.user = undefined` and proceeds to the public handler (e.g. `isFavourited: false`).
  - If a valid token is provided: verifies the JWT and attaches `req.user = payload` (allowing `isFavourited: true`).
  - **If an expired or malformed token is provided:** throws `TokenExpiredError` / `JsonWebTokenError` and halts with HTTP 401.

### 2.2 Client-Side Defect Mechanics
In `mobile/src/services/api/apiClient.ts`:
1. `request()` attached the available access token if present, regardless of whether `options.requiresAuth` was `true` or `false`.
2. When the token expired, public property queries (such as `GET /properties/:id`) received HTTP 401 from `optionalAuth`.
3. The token refresh branch evaluated `options.requiresAuth !== false`. Because `requiresAuth` was explicitly `false`, token refresh was skipped.
4. Execution fell through to line 274:
   ```ts
   // 3. For any other 401 or non-retriable failure
   if (response.status === 401 && !isRetry) {
     this.notifySessionExpired(normalizedError.message);
   }
   ```
5. `this.notifySessionExpired()` informed `AuthContext`, which cleared the user session and signed the user out of the application while viewing public content.

---

## 3. Architecture of the Remediation

```mermaid
flowchart TD
    Req["apiClient.request(endpoint, options)"] --> CheckMode{"options.requiresAuth === false?"}
    
    subgraph ModeA ["Mode A: Required Auth (requiresAuth: true / default)"]
        CheckMode -- "No" --> SendAuth["Attach Bearer Token & Dispatch"]
        SendAuth --> ResA{"Response Status"}
        ResA -- "200 OK" --> SuccessA["Return Success Enveloped Data"]
        ResA -- "401 Unauthorized" --> RefreshMutex{"Execute Concurrency Mutex Refresh"}
        RefreshMutex -- "Refresh OK" --> RetryA["Retry Request with Fresh Token (isRetry=true)"]
        RetryA --> FinalResA["Return Retried Response"]
        RefreshMutex -- "Refresh Failed" --> ExpireA["Clear Secure Storage & notifySessionExpired()"]
    end

    subgraph ModeB ["Mode B: Optional Auth (requiresAuth: false)"]
        CheckMode -- "Yes" --> IsRefreshing{"Is Refresh Mutex Active?"}
        IsRefreshing -- "Yes (Token Known Expired)" --> SendAnonDirect["Dispatch Anonymously (No Bearer)"]
        IsRefreshing -- "No" --> IsRetryCheck{"isRetry === true?"}
        IsRetryCheck -- "Yes (Anonymous Retry)" --> SendAnonDirect
        IsRetryCheck -- "No" --> AttachIfAvail["Attach Bearer Token if Available"]
        AttachIfAvail --> SendOpt["Dispatch Request"]
        SendAnonDirect --> ResAnon{"Response Status"}
        SendOpt --> ResB{"Response Status"}
        
        ResB -- "200 OK" --> SuccessB["Return Success Data (with Authenticated Metadata)"]
        ResB -- "401 Unauthorized" --> HadAuth{"Had Authorization Header?"}
        
        HadAuth -- "Yes (Expired Token)" --> StripAuth["Strip Authorization Header<br/>Preserve Custom Headers & Query Params"]
        StripAuth --> RetryAnon["Retry Anonymously with isRetry=true"]
        RetryAnon --> ResAnon
        
        HadAuth -- "No" --> ReturnErrorB["Return Error Safely<br/>(Do NOT call notifySessionExpired)"]
        
        ResAnon -- "200 OK" --> SuccessAnon["Return Public Data (isFavourited: false)"]
        ResAnon -- "401 / Other Error" --> ReturnErrorB
    end
```

### 3.1 Design Principles Enforced
1. **Zero Premature Logouts:** Under no circumstances does an optional-auth request (`requiresAuth: false`) trigger `notifySessionExpired()` or clear tokens in `secureStore`.
2. **Transparent Anonymous Fallback:** When a token expires during public browsing, the request is immediately retried without `Authorization`, delivering public data seamlessly to the user.
3. **Strict Loop Prevention:** Anonymous fallback sets `isRetry = true`. If the anonymous retry fails for any reason (401, 404, 500), it halts immediately without re-entering retry logic.
4. **Header & Context Preservation:** When `Authorization` is stripped, query parameters (`?city=Lagos&minPrice=50000`), custom headers (`X-Custom-Filter`, `X-Client-Platform`), standard headers (`Accept`, `Content-Type`, `X-Request-Id`), and request bodies are completely preserved.
5. **Mutex Isolation & Concurrency Safety:**
   - Optional-auth requests do not lock or block on the refresh mutex.
   - If a refresh mutex is currently active (`this.isRefreshing = true`), optional-auth requests proceed anonymously without blocking, avoiding unnecessary 401 roundtrips.
6. **No Stale Credential Restoration:** Anonymous fallbacks do not write to or restore storage.

---

## 4. Implementation Details & Code Diff

**File Modified:** `mobile/src/services/api/apiClient.ts`

### 4.1 Token Attachment Modification
Lines 206–216:
```ts
    // Attach Bearer token if available (and not an anonymous fallback retry)
    const isAnonymousRetry = options.requiresAuth === false && isRetry;
    if (!isAnonymousRetry) {
      // If a refresh is in progress, optional-auth requests proceed anonymously
      // to avoid attaching a known-expired token and incurring an unnecessary 401
      const shouldAttachToken = !(options.requiresAuth === false && this.isRefreshing);
      const token = shouldAttachToken ? await this.resolveToken() : null;
      if (token && !headers['Authorization'] && !headers['authorization']) {
        headers['Authorization'] = `Bearer ${token}`;
      }
    }
```

### 4.2 Mode B Optional-Auth Handler & 401 Guard
Lines 240–306:
```ts
        // 2A. Mode B: Optional Auth 401 Handling — Fallback to Anonymous Request
        if (
          response.status === 401 &&
          options.requiresAuth === false &&
          !isRetry
        ) {
          // If an Authorization header was attached, retry once anonymously without it
          const hadAuth = Boolean(headers['Authorization'] || headers['authorization']);
          if (hadAuth) {
            const retriedHeaders = { ...headers };
            delete retriedHeaders['Authorization'];
            delete retriedHeaders['authorization'];

            const retriedCustomHeaders = { ...(options.customHeaders || {}) };
            delete retriedCustomHeaders['Authorization'];
            delete retriedCustomHeaders['authorization'];

            const cleanOptionsHeaders = {
              ...((options.headers as Record<string, string>) || {}),
            };
            delete cleanOptionsHeaders['Authorization'];
            delete cleanOptionsHeaders['authorization'];

            return this.request<T>(
              endpoint,
              {
                ...options,
                headers: {
                  ...retriedHeaders,
                  ...cleanOptionsHeaders,
                },
                customHeaders: retriedCustomHeaders,
              },
              true // isRetry = true prevents loop and marks anonymous retry
            );
          }

          // If sent without auth and still received 401, return error without session expiration
          return {
            success: false,
            error: normalizedError,
          };
        }

        // 2B. Mode A: Required Auth 401 Unauthorized handling with Concurrency Mutex Refresh
        if (
          response.status === 401 &&
          options.requiresAuth !== false &&
          !isRetry &&
          !this.isAuthBypassEndpoint(endpoint)
        ) {
          const newAccessToken = await this.executeTokenRefresh();

          if (newAccessToken) {
            // Retry request with fresh access token
            const retriedHeaders = {
              ...headers,
              Authorization: `Bearer ${newAccessToken}`,
            };
            return this.request<T>(
              endpoint,
              {
                ...options,
                headers: retriedHeaders,
              },
              true
            );
          } else {
            return {
              success: false,
              error: {
                code: 'UNAUTHORIZED',
                message: normalizedError.message || 'Session expired. Please log in again.',
                status: 401,
              },
            };
          }
        }

        // 3. For any other 401 or non-retriable failure (only if requiresAuth !== false)
        if (response.status === 401 && !isRetry && options.requiresAuth !== false) {
          this.notifySessionExpired(normalizedError.message);
        }

        return {
          success: false,
          error: normalizedError,
        };
```

---

## 5. Automated Regression Test Suite

An automated regression test suite was created in `mobile/test/optional-auth-remediation.test.ts` and integrated into the global runner `mobile/test/runner.ts`.

| # | Test Scenario | Verified Assertions | Status |
|---|---|---|:---:|
| 1 | **Guest request** | Unauthenticated user (`token = null`); verifies no `Authorization` header attached; receives HTTP 200 public data. | **PASS** |
| 2 | **Valid optional token** | Authenticated user with valid token; verifies `Authorization: Bearer <valid>` attached; receives HTTP 200 with `isFavourited: true`. | **PASS** |
| 3 | **Expired optional token fallback (AUDIT-F3-01)** | Expired token triggers 401; client traps 401; verifies `onSessionExpired` NOT called; tokens in `secureStore` NOT cleared; retried anonymously without `Authorization`; receives 200 with `isFavourited: false`. | **PASS** |
| 4 | **Anonymous retry failure** | Both initial and anonymous retry return 401; client safely returns failure; exactly 2 fetch calls made (no infinite loop); `onSessionExpired` NOT called; stored tokens remain intact. | **PASS** |
| 5 | **Required-auth request regression** | Protected request with `requiresAuth: true` receives 401; client dispatches `/auth/refresh`; rotates tokens in `secureStore`; retries with fresh token; succeeds with HTTP 200. | **PASS** |
| 6 | **Concurrent requests** | 3 simultaneous optional-auth requests with expired tokens receive 401; each retries anonymously exactly once (total 6 requests); no promise rejections; zero session expiration calls. | **PASS** |
| 7 | **Header preservation** | Request with custom headers (`X-Custom-Filter`, `X-Client-Platform`), query params, and body; verifies retry preserves URL params, custom headers, standard headers, and body, while strictly omitting `Authorization`. | **PASS** |
| 8 | **No stale credential restoration** | User logs out during in-flight optional request; verifies anonymous fallback does not restore credentials to memory or `secureStore`. | **PASS** |

---

## 6. Verification & Quality Gates

All automated quality gates were executed within the mobile workspace:

### 6.1 TypeScript Strictness Check
```bash
npm run typecheck
```
**Result:** 0 errors. Strict TypeScript compliance verified.

### 6.2 ESLint Static Analysis
```bash
npm run lint
```
**Result:** 0 errors, 0 warnings.

### 6.3 Automated Test Suite
```bash
npm test
```
**Result:** 13 test suites passed, 0 failed.
```text
========================================================================
House Rental Mobile — Frontend Test Suite (Slices 1, 2 & 3)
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

------------------------------------------------------------------------
Test Suites: 13 passed, 0 failed, 13 total
Duration:    38ms
------------------------------------------------------------------------
```

### 6.4 Expo Public Configuration Check
```bash
npx expo config --type public
```
**Result:** Valid configuration. Package `com.houserental.app`, SDK 50.0.0.

### 6.5 Production Bundle Exports (iOS & Android)
```bash
npx expo export -p ios --output-dir /tmp/expo-ios-export-remediation
npx expo export -p android --output-dir /tmp/expo-android-export-remediation
```
**Result:**
- iOS: Hermes bytecode bundle `entry-f020314edd9d4bc7bbc9b2ec8d832fd3.hbc` (2.58 MB), 24 assets exported successfully.
- Android: Hermes bytecode bundle `entry-e240f10c2e59619bdb0bab7748ff416f.hbc` (2.58 MB), 24 assets exported successfully.

---

## 7. Backend & Database Isolation Verification

Per project constraints, the backend application and databases were strictly isolated throughout remediation:
- `backend/prisma/dev.db` SHA-256: `8e58ebb9db69048e518bc62977a8879349356452f710c05276d98fa4da7af66a` (Unchanged)
- `backend/prisma/test.db` SHA-256: `f0977260841f7fe6fb009520debd5ff910803308ea4f631f88567263bd3cd07f` (Unchanged)
- Modified files in `backend/`: **0 files**

> [!NOTE]
> **Open Condition AUDIT-F2-01 Status:**  
> Finding `AUDIT-F2-01` (logout-vs-in-flight-refresh race condition) was previously accepted as a deferred condition for Milestone B in the Slice 2 Independent Audit. This targeted remediation focused strictly on finding `AUDIT-F3-01`.

---

## 8. Conclusion

Finding **AUDIT-F3-01** has been remediated. The API client now supports optional authentication without risking premature session expiration, infinite retry loops, or credential leaks.

**Status:** `REMEDIATED — READY FOR INDEPENDENT VERIFICATION`
