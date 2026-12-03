# House Rental — Frontend Security Design Specification

**Role:** Senior React Native Architect, Mobile Security Engineer & Technical Lead  
**Project:** House Rental  
**Phase:** Frontend — Architecture & Integration Design  
**Status:** ARCHITECTURE DESIGN  
**Date:** November 23, 2026  

---

## 1. Threat Model & Security Scope

The mobile client is an untrusted environment operating on user-controlled hardware. The frontend security architecture operates under a **Zero-Trust Model**:
1. The backend is the single authority for authentication, authorization, and data validation.
2. The client must never store sensitive secrets (passwords, encryption keys, unencrypted session tokens) in vulnerable storage.
3. The client must defend against session hijacking, token replay attacks, sensitive PII data leakage, and unauthorized role elevation.

---

## 2. Secure Token Storage Architecture

### 2.1 Hardware-Backed Keyring Storage
Authentication tokens are stored using `expo-secure-store`, utilizing operating-system-level hardware cryptography:
- **iOS:** Apple Keychain services configured with `kSecAttrAccessibleAfterFirstUnlockThisDeviceOnly`. This ensures keys are never included in iCloud backups and are inaccessible when the device is locked.
- **Android:** Android KeyStore Provider with AES-256 GCM encryption backed by Android SharedPreferences.

### 2.2 Strict Storage Segmentation

| Data Element | Storage Location | Encryption Method | Persistence Lifecycle |
| :--- | :--- | :--- | :--- |
| **Refresh Token** | `expo-secure-store` | OS Hardware Keychain / KeyStore | Survives app restarts; purged on logout or revocation |
| **Access Token** | Memory (`AuthContext`) | In-memory React State (backed by SecureStore) | Re-read on cold boot; rotated every 15 minutes |
| **User Profile DTO** | `expo-secure-store` | Encrypted JSON | Fast cold boot UI initialization |
| **UI Preferences** | `@react-native-async-storage/async-storage` | Unencrypted (Theme, language, onboarding seen) | Non-sensitive preferences only |
| **Passwords** | **NEVER PERSISTED** | Transient state during form submission | Cleared from memory immediately after API call |
| **Password Reset Token** | In-memory route query param | Never written to storage | Cleared upon successful password reset |

> [!CAUTION]
> **Prohibited Practice:** `AsyncStorage` is completely forbidden for access tokens, refresh tokens, passwords, or personal identity numbers.

---

## 3. Rotating Refresh Token Defense & Concurrency Mutex

The House Rental backend implements cryptographic refresh token rotation with token family reuse detection (FR-P1-01 / Auth Security).

### 3.1 The Concurrency Hazard
If a mobile user triggers multiple concurrent API requests with an expired access token:
1. Both requests attempt to refresh using the current refresh token.
2. The first request succeeds, rotating the token family and invalidating the previous token.
3. The second request presents the now-invalidated refresh token.
4. The backend interprets this as an active replay attack (token theft) and **revokes the entire token family**, forcing an unexpected session termination.

### 3.2 Client-Side Concurrency Mutex
The mobile API client solves this with an in-memory refresh lock:

```typescript
// src/services/storage/tokenLock.ts
class TokenLockManager {
  private isRefreshing = false;
  private refreshPromise: Promise<string> | null = null;

  async acquireLockAndRefresh(refreshFn: () => Promise<string>): Promise<string> {
    if (this.isRefreshing && this.refreshPromise) {
      // Re-use active refresh promise for concurrent callers
      return this.refreshPromise;
    }

    this.isRefreshing = true;
    this.refreshPromise = (async () => {
      try {
        const newAccessToken = await refreshFn();
        return newAccessToken;
      } finally {
        this.isRefreshing = false;
        this.refreshPromise = null;
      }
    })();

    return this.refreshPromise;
  }
}

export const tokenLockManager = new TokenLockManager();
```

---

## 4. Mandatory Password-Reset Security Architecture (The 5 Rules)

Pursuant to `PRD.md`, `.agents/rules/security.md`, and `AUDIT-SEC-P2-05`, the mobile frontend strictly complies with the **5 Mandatory Security Rules for Password Reset**:

```mermaid
sequenceDiagram
    participant User
    participant Email as Email Client
    participant App as Mobile App (Expo Router)
    participant WebFallback as Web Fallback Server
    participant Backend as House Rental API

    User->>App: Request reset on (auth)/forgot-password
    App->>Backend: POST /api/v1/auth/forgot-password { email }
    Backend-->>App: 200 OK (Generic anti-enumeration message)
    Backend->>Email: Dispatches reset link (https://houserental.app/reset-password?token=XYZ)
    
    alt App is Installed (Universal Link / App Link)
        User->>Email: Taps reset link in email
        Email->>App: OS intercepts HTTPS link & routes to (auth)/reset-password?token=XYZ
        Note over App: Rule 1: Extract token strictly from query param<br/>Rule 2: Mask token in UI (never display or log)<br/>Rule 3: Client-side password complexity validation
        App->>App: User enters newPassword & confirmPassword
        App->>App: Validates matching passwords & complexity rules
        Note over App: Rule 4: Submit payload { token, newPassword }<br/>Backend executes Argon2id hashing
        App->>Backend: POST /api/v1/auth/reset-password { token, newPassword }
        alt Reset Successful
            Backend-->>App: 200 OK { success: true, message: "..." }
            Note over App: Rule 5: Purge token from memory,<br/>replace navigation to (auth)/login
            App->>App: Set token to null & clear state
            App->>User: Display success confirmation dialog
            App->>App: router.replace('/(auth)/login')
        else Invalid or Expired Token
            Backend-->>App: 400 Bad Request ("Invalid or expired password reset token")
            App->>User: Display error with "Request New Link" action
        end
    else App Not Installed (Web Fallback)
        User->>Email: Taps reset link in email
        Email->>WebFallback: Browser opens https://houserental.app/reset-password?token=XYZ
        WebFallback->>User: Renders secure responsive reset form & app download links
        User->>WebFallback: Submits new password
        WebFallback->>Backend: POST /api/v1/auth/reset-password { token, newPassword }
        Backend-->>WebFallback: 200 OK (Password updated, sessions revoked)
    end
```

### 4.1 The 5 Enforced Rules:
1. **Rule 1 (Parameter Extraction Only):** The reset screen (`(auth)/reset-password.tsx`) strictly extracts the token from route parameters (`const { token } = useLocalSearchParams<{ token?: string }>()`). The screen never renders an editable text input for the token.
2. **Rule 2 (Token Masking):** The token value is never rendered on screen, never logged to console or telemetry, and never displayed in visible text elements.
3. **Rule 3 (Client-Side Complexity Validation):** The mobile client validates password strength and matching confirmation locally before network transmission using a strict Zod schema:
   - Minimum 8 characters in length.
   - At least 1 uppercase letter (`[A-Z]`).
   - At least 1 lowercase letter (`[a-z]`).
   - At least 1 numerical digit (`[0-9]`).
   - At least 1 special character / symbol (`[^A-Za-z0-9]`).
   - Confirmation match check (`newPassword === confirmPassword`).
   - *Note on Cryptography:* **The mobile client does NOT run Argon2id.** Argon2id password hashing is performed exclusively by the backend service upon receipt of the payload.
4. **Rule 4 (Exact API Contract & Backend Argon2id):** The mobile client transmits `{ token, newPassword }` over TLS to `POST /api/v1/auth/reset-password`. The backend validates the single-use token hash, hashes `newPassword` using Argon2id (`@node-rs/argon2` with OWASP-recommended parameters: 64 MiB memory, 3 iterations, 4 parallelism threads), updates the database in a transaction, marks the token as used, and invalidates all existing user refresh tokens.
5. **Rule 5 (Immediate State Purge & Stack Cleanup):**
   - Upon receiving `200 OK`, all in-memory variables holding the raw reset token are immediately set to `null` and garbage-collected.
   - The token is NEVER written to `expo-secure-store`, `AsyncStorage`, SQLite, or local cache.
   - The navigation stack executes `router.replace('/(auth)/login')`. Using `replace` instead of `push` purges the reset route and its query parameters from the active navigation history, preventing the user from using the hardware Back button or swipe gestures to revisit the consumed form.

### 4.2 Deep Link & Universal Link Specifications
- **Approved Link Format:** Pursuant to `AUDIT-SEC-P2-04`, the reset URL generated by the backend and dispatched via Resend uses the WHATWG URL API:
  `${PASSWORD_RESET_URL_BASE}?token=<rawResetToken>`
  The query string strictly contains only the `token` parameter. No email address, user ID, or PII is ever embedded in the reset URL.
- **iOS Universal Links:** Configured via `apple-app-site-association` hosted at `https://houserental.app/.well-known/apple-app-site-association`, mapping `/reset-password*` directly to the iOS app bundle identifier.
- **Android App Links:** Configured via `.well-known/assetlinks.json` hosted at `https://houserental.app/.well-known/assetlinks.json`, registering the SHA-256 certificate fingerprint for seamless app opening.
- **Custom URI Scheme Fallback:** For local development and Expo Go testing, the custom scheme `houserental://reset-password?token=XYZ` is registered in `app.json`.
- **Handling When App is Not Installed:**
  If the user taps the link on a desktop computer, or on a mobile device where the House Rental app is not yet installed, the HTTPS link seamlessly resolves in the web browser to `https://houserental.app/reset-password?token=XYZ`. The web host serves a lightweight, responsive reset form that allows the user to complete their password reset directly without being stranded or locked out of their account, alongside links to install the mobile app from the App Store or Google Play.

---

## 5. Privacy Architecture & PII Gating

### 5.1 Exact Property Address Privacy
Public listings in Nigeria carry physical security and privacy risks. The mobile app strictly enforces address privacy:
- **Public & Unauthenticated Discovery:** Property cards and search results display **only** `displayAddress` (e.g., *"Admiralty Way, Lekki Phase 1"*).
- **Map View Privacy:** Geographic coordinates (`approxLatitude`, `approxLongitude`) are deliberately fuzzed by the backend. The map renders an area circle (e.g., 500m radius) rather than a pinpoint marker.
- **Exact Address Gating:** Exact street numbers, flat numbers, and pinpoint coordinates (`exactAddress`, `exactLatitude`, `exactLongitude`) are only rendered if returned by the backend (granted solely to the property owner, platform administrators, or a tenant with an `ACCEPTED` viewing request).

### 5.2 Host Contact Information Gating
- Public listing headers do not display direct host phone numbers or email addresses.
- Tenants can contact hosts through the in-app message inquiry endpoint (`POST /properties/:id/contact`) or receive contact information after their viewing request is approved.

---

## 6. Image Upload & File Security (FR-14 Protocol)

The mobile upload pipeline in `src/hooks/useImageUpload.ts` enforces multi-layer defense:

1. **Pre-Upload Client Validation:**
   - **Allowed MIME Types:** Strictly `image/jpeg`, `image/png`, `image/webp`.
   - **File Size Limit:** Hard cap at 5MB (`5 * 1024 * 1024` bytes). Oversized files are rejected locally with user feedback.
   - **Gallery Limits:** Listings may contain at most 10 photos.
2. **Temporary File Hygiene:**
   - Uploaded camera/library images cached in temporary device storage are pruned using `expo-file-system` upon successful upload.
3. **Separation of Live vs Staged Uploads:**
   - Live draft properties use `POST /properties/:id/images`.
   - Published properties with pending edits use `POST /properties/:id/images/stage` to prevent unreviewed photos from appearing publicly.

---

## 7. Account Suspension & Immediate Invalidation

When an administrator suspends an account (`POST /api/v1/admin/users/:id/suspend`), the backend revokes all active refresh tokens.

### 7.1 Mobile Interception
1. The next authenticated request made by the suspended user receives `401 Unauthorized` or `403 Forbidden` with error code `ACCOUNT_SUSPENDED`.
2. The Axios response interceptor intercepts this code:
   ```typescript
   if (error.response?.data?.error?.code === 'ACCOUNT_SUSPENDED') {
     await secureStore.clearTokens();
     authEventEmitter.emit('ACCOUNT_SUSPENDED', error.response.data.error.message);
   }
   ```
3. The root navigation guard detects the revoked authentication state and instantly transitions the view to `/(auth)/login.tsx`, presenting an informational suspension notice.

---

## 8. Client Logging & Production Hardening

1. **Production Build Sanitization:**
   - In production release builds (`__DEV__ === false`), all `console.log` and `console.debug` statements are stripped via Babel plugin `transform-remove-console`.
2. **Development Logger Sanitizer:**
   - In development mode, a client-side logger masks authorization tokens, passwords, and user email addresses before printing to Metro or device logs.
3. **Deep Link Validation:**
   - Inbound deep link URLs are validated against a strict scheme whitelist (`houserental://`). Malformed URLs or scripts are rejected.
