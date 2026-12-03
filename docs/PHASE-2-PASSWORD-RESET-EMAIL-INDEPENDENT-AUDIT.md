# House Rental — Phase 2, Task 1: Independent Password-Reset Email Security Audit

**Auditor:** Senior Backend Security Engineer & Independent Test Auditor  
**Project:** House Rental  
**Phase:** Phase 2 — Operations & Data Reliability  
**Task:** Task 1 — Production Password-Reset Email Delivery  
**Mode:** STRICTLY READ-ONLY AUDIT  
**Status:** IMPLEMENTATION AUDIT COMPLETE  
**Date:** November 23, 2026

---

## 1. Executive Summary & Audit Verdict

An independent, strictly read-only security audit of the House Rental backend's password-reset email delivery implementation was conducted. The audit inspected the Resend SDK integration, service abstraction layer, password-reset lifecycle, token security, logging paths, environment configuration, URL construction, and test suites.

### Audit Verdict: **PASS WITH CONDITIONS**

**Justification:**  
The implementation successfully satisfies all primary architectural and security requirements:
- The official `resend` SDK (`^6.39.0`) is cleanly integrated with an extensible `IEmailService` abstraction.
- Password-reset URLs strictly contain **only** `?token=<encoded-token>` with zero exposure of user emails, user IDs, or other personal data.
- Token invalidation on delivery failure is implemented and verified.
- Anti-enumeration defense correctly returns generic responses for non-existent users and triggers zero dispatches.
- Production environment validation fails closed if Resend configuration is missing or invalid.
- Strict test database isolation (`test.db`) was preserved, and `dev.db` remained completely untouched (byte-identical SHA-256).
- All **17 test suites** passed with **351 verified passing tests** (zero regressions, zero weakened assertions).

No Critical or High-severity vulnerabilities were identified. Seven findings (1 Medium, 5 Low, 1 Informational) were recorded and structured into actionable conditions for future deployment and frontend integration.

---

## 2. Scope & Files Inspected

The audit encompassed the following codebase areas and artifacts:

| Category | Files Inspected |
| :--- | :--- |
| **Email Subsystem** | `backend/src/lib/email/email.interface.ts`<br>`backend/src/lib/email/email.templates.ts`<br>`backend/src/lib/email/resend.service.ts`<br>`backend/src/lib/email/mock.service.ts`<br>`backend/src/lib/email/index.ts` |
| **Authentication & Core** | `backend/src/modules/auth/auth.service.ts`<br>`backend/src/modules/auth/auth.controller.ts`<br>`backend/src/modules/auth/auth.routes.ts`<br>`backend/src/modules/auth/auth.schemas.ts` |
| **Configuration & Security** | `backend/src/config/env.ts`<br>`backend/.env.example`<br>`backend/.env`<br>`.gitignore` |
| **Installed Dependencies** | `backend/package.json`<br>`backend/node_modules/resend/package.json`<br>`backend/node_modules/resend/dist/index.d.cts`<br>`backend/node_modules/resend/dist/index.cjs` |
| **Test Suites & Fixtures** | All 17 test suites in `backend/tests/` (including `tests/email-service.test.ts`, `tests/auth.test.ts`, `tests/env-validation.test.ts`) |
| **Documentation & Reports** | `docs/PHASE-2-PASSWORD-RESET-EMAIL-IMPLEMENTATION-PLAN.md`<br>`docs/PHASE-2-PASSWORD-RESET-EMAIL-IMPLEMENTATION-REPORT.md`<br>`PRD.md`<br>`AGENTS.md` |

---

## 3. Detailed Audit Findings by Security Check

### Check A: Resend SDK Response Handling

#### 1. SDK API Contract Analysis
The installed Resend SDK (`resend@6.39.0`) was inspected in `node_modules/resend/dist/index.d.cts` and `dist/index.cjs`.

The method signature for `resend.emails.send(payload)` returns `Promise<CreateEmailResponse>`, where:
```typescript
type CreateEmailResponse = ({
  data: CreateEmailResponseSuccess; // { id: string }
  error: null;
} | {
  error: ErrorResponse;             // { message: string; name: RESEND_ERROR_CODE_KEY }
  data: null;
}) & {
  headers: Record<string, string> | null;
};
```
Inside the SDK's `fetchRequest()` implementation:
- If an HTTP 4xx or 5xx status is returned by the Resend API, the SDK parses the JSON response and returns `{ data: null, error: parsedError }`.
- If a low-level network failure occurs (DNS resolution failure, socket hangup, connection refused), the SDK catches the fetch error and returns `{ data: null, error: { name: 'application_error', message: 'Unable to fetch data...' } }`.
- The SDK does **not** throw unhandled exceptions on normal API errors or network errors; it encapsulates them into the `error` property.

#### 2. Service Implementation Analysis
In `backend/src/lib/email/resend.service.ts` (lines 33–50):
```typescript
const { data, error } = await this.resend.emails.send({ ... });

if (error) {
  throw new Error(`Resend email delivery failed: ${error.message || 'Unknown provider error'}`);
}

return {
  messageId: data?.id || 'resend_ok',
  success: true,
  timestamp: new Date(),
};
```
- When `error` is populated, `ResendEmailService` throws a sanitized error, which bubbles to `AuthService.forgotPassword()` and triggers immediate token rollback.
- **Finding AUDIT-SEC-P2-01 (Low):** If Resend returns an unexpected response structure where `error` is null but `data?.id` is missing, `data?.id || 'resend_ok'` falls back to `'resend_ok'` without throwing, treating unconfirmed delivery as success.

---

### Check B: Token and Sensitive-Data Leakage

#### 1. Logging Paths
All logging paths in `backend/src/` were audited for potential credential and PII leakage.
- **Reset Token:** The raw reset token is never logged by `AuthService`, `ResendEmailService`, or `MockEmailService`.
- **Reset URL:** The complete reset URL containing the token is passed directly to the email template generator and is never passed to `console.log` or `console.error`.
- **Resend API Key & Authorization Headers:** The Resend SDK internally logs errors only when `this.debug` is enabled (`process.env.RESEND_DEBUG`). In `resend.service.ts`, error messages are explicitly sanitized (`error.message`) and do not log request headers or the API key.
- **HTTP Middleware:** There is currently no request-logging middleware (e.g. Morgan or Pino) capturing query strings or request bodies in production. Backend routes use `POST` with JSON bodies for `/api/v1/auth/reset-password`.
- **Finding AUDIT-SEC-P2-02 (Low):** In `AuthService.forgotPassword()` (lines 321–324):
  ```typescript
  console.error(
    '[Security Alert] Password reset email dispatch failed. Reset token invalidated for user protection.',
    error instanceof Error ? error.message : 'Unknown email dispatch error'
  );
  ```
  `error.message` is logged without redaction. If an upstream exception from Resend or a future network client includes the recipient's email address (e.g., `"Unverified recipient email: user@domain.com"`), that email address would be written to stderr.

---

### Check C: Failure During Token Invalidation (Rollback Analysis)

In `AuthService.forgotPassword()` (lines 307–328):
```typescript
    try {
      await this.emailService.sendPasswordResetEmail({
        to: user.email,
        recipientName: user.name,
        resetUrl,
        expiresInMinutes: env.PASSWORD_RESET_EXPIRATION_MINUTES,
      });
    } catch (error) {
      // Invalidate newly created token if email dispatch fails to prevent undelivered active tokens
      await prisma.passwordResetToken.update({
        where: { id: createdToken.id },
        data: { isUsed: true },
      });

      console.error(
        '[Security Alert] Password reset email dispatch failed. Reset token invalidated for user protection.',
        error instanceof Error ? error.message : 'Unknown email dispatch error'
      );

      // Return generic response without debugResetToken on delivery failure
      return genericResponse;
    }
```

#### Dual-Failure Scenario Analysis:
What occurs if email delivery fails **and** the subsequent `prisma.passwordResetToken.update()` ALSO fails (e.g., database connection loss, SQLite timeout, disk full)?
1. **Exception Propagation:** The database error throws out of the `catch` block and is caught by Express `errorHandler`, returning an `HTTP 500 Internal Server Error`.
2. **Account Enumeration:** The caller does not receive the generic `200 OK` response; they receive a 500 error.
3. **Token Usability Assessment:**
   - The token record in the database remains `isUsed: false`.
   - However, the raw token was generated in memory (`rawResetToken`) and was **never delivered** to the user via email.
   - The API response returned a 500 error without exposing `rawResetToken` (even in dev/test, `debugResetToken` is in the unreached return statement).
   - An external attacker cannot obtain or brute-force the 32-byte cryptographically random token (256 bits of entropy).
   - The token will expire naturally after 15 minutes (`expiresAt`).
4. **Finding AUDIT-SEC-P2-03 (Low to Medium):** The secondary rollback update is not wrapped in its own `try/catch`. A secondary database failure causes an unhandled 500 error instead of maintaining the safe generic response.

---

### Check D: Reset URL Construction & Encoding

In `AuthService.forgotPassword()` (line 304):
```typescript
const resetUrl = `${env.PASSWORD_RESET_URL_BASE}?token=${encodeURIComponent(rawResetToken)}`;
```

1. **Protocol Verification:** `validateEnv()` in `backend/src/config/env.ts` enforces `parsedUrl.protocol === 'https:'` in production. HTTP URLs are rejected at startup.
2. **Parameter Restriction:** Query parameters contain **only** `token`. Parameters `email`, `userId`, `id`, `role`, or timestamps are strictly excluded.
3. **Encoding:** `encodeURIComponent(rawResetToken)` is applied, ensuring URL safety.
4. **Finding AUDIT-SEC-P2-04 (Low):** URL construction uses string concatenation (`?token=...`). If `PASSWORD_RESET_URL_BASE` contains pre-existing query parameters (e.g. `.../reset?source=web`) or fragments (`...#section`), string concatenation produces a malformed query string (`?source=web?token=...`) or places the token inside the fragment (`#section?token=...`). Using the WHATWG `URL` class (`new URL(base)`) would make URL assembly impervious to base formatting variations.

---

### Check E: Frontend Reset-Page Security Specification

The frontend application has not yet been built. However, because the password-reset token is transported via the URL query string to the frontend application, the frontend must implement strict defensive controls.

- **Finding AUDIT-SEC-P2-05 (Medium):** The requirements for the future frontend reset screen are not yet formally documented in `PRD.md` or `.agents/rules/`.
- **Mandatory Frontend Requirements Recorded by Audit:**
  1. `Referrer-Policy: no-referrer`: The HTTP response serving the password-reset page must emit `Referrer-Policy: no-referrer` to prevent the reset URL and token from being leaked in the `Referer` header to external resources.
  2. **Zero Third-Party Scripts:** The reset page must not load external analytics, trackers, marketing scripts, or third-party fonts (e.g., Google Analytics, Hotjar, Facebook Pixel) that can access `window.location.search`.
  3. **No Local Persistence:** The raw reset token must never be stored in `localStorage`, `sessionStorage`, or unencrypted cookies.
  4. **Token Removal from Visible URL:** Upon page load, the frontend script should extract the token into an in-memory variable and immediately strip the query parameter from the address bar using `window.history.replaceState({}, document.title, window.location.pathname)`.
  5. **Telemetry Redaction:** The client error monitoring system (e.g. Sentry) must be configured to scrub `token` query parameters from logged URLs.

---

### Check F: Environment and Sender Configuration

1. **Production Resend Enforcement:**
   - In `backend/src/config/env.ts`: `validateEnv()` strictly rejects `EMAIL_PROVIDER="mock"` when `NODE_ENV === 'production'`.
   - `MockEmailService` contains a constructor and execution guard throwing a security violation in production.
   - `createEmailService()` defaults strictly to `ResendEmailService` in production.
2. **Placeholder and Missing Key Rejection:**
   - `validateEnv()` verifies `RESEND_API_KEY` is present and matches against `KNOWN_DEV_PLACEHOLDERS`.
   - Missing or placeholder keys abort production server startup.
3. **No Committed Secrets:**
   - `backend/.env` contains only development dummy values (`PORT=5001`, `dev-cloud`).
   - `.gitignore` correctly includes `.env`, `.env.*`, and `*.db`.
4. **Finding AUDIT-SEC-P2-06 (Low):** `EMAIL_FROM` is validated only as `z.string()`. In production, an empty string or invalid syntax (missing `@`) is not caught during startup validation, which would defer failure until the first email dispatch.
5. **DNS Setup Instructions:**
   - Resend requires DKIM, SPF, DMARC, and MX records. The audit verified that DNS records must be generated dynamically from the Resend console for the user's specific domain rather than hardcoding static records.

---

### Check G: Test Integrity and Regression Analysis

#### 1. Actual Runner Test Counts
The complete test suite was executed in test database isolation (`DATABASE_URL="file:./test.db"`):
- All **17 test suites** passed cleanly.
- Actual test assertions executed and passed: **351 tests** (0 failed).
- Breakdown across suites:
  1. `test-db-isolation.test.ts`: **6** passed
  2. `env-validation.test.ts`: **13** passed (+3 email env security tests)
  3. `storage-failclosed.test.ts`: **6** passed
  4. `rate-limit.test.ts`: **7** passed
  5. `sqlite-wal.test.ts`: **7** passed
  6. `lifecycle.test.ts`: **6** passed
  7. `auth.test.ts`: **26** passed (+1 token rollback test)
  8. `property.test.ts`: **36** passed
  9. `viewing-request.test.ts`: **25** passed
  10. `notification.test.ts`: **18** passed
  11. `discovery.test.ts`: **32** passed
  12. `contact-dashboard.test.ts`: **22** passed
  13. `profile.test.ts`: **21** passed
  14. `admin-user.test.ts`: **24** passed
  15. `report.test.ts`: **37** passed
  16. `image-upload.test.ts`: **49** passed
  17. `email-service.test.ts`: **16** passed (new dedicated suite)
  - **Sum: 6 + 13 + 6 + 7 + 7 + 6 + 26 + 36 + 25 + 18 + 32 + 22 + 21 + 24 + 37 + 49 + 16 = 351 passed tests.**

#### 2. Reconciliation with Prior Reports
- **Finding AUDIT-SEC-P2-07 (Informational):** The Phase 2 Task 1 implementation report cited 347 tests due to legacy numbers in prior Phase 1 markdown summary tables. The actual test runner execution confirms that **351 tests** are running and passing. Zero tests were removed, bypassed, or weakened.

#### 3. Database Isolation Verification
- Development database `backend/prisma/dev.db` SHA-256 hash was verified:
  `8e58ebb9db69048e518bc62977a8879349356452f710c05276d98fa4da7af66a`
- The hash is 100% identical before and after all test runs. Isolation is completely intact.

#### 4. Typecheck, Lint, and Build
- `npm run typecheck` &rarr; 0 errors.
- `npm run lint` &rarr; 0 errors.
- `npm run build` &rarr; 0 errors.

---

## 4. Confirmed Findings Register

| Ref ID | Severity | Affected File & Lines | Summary | Security / Operational Impact |
| :--- | :---: | :--- | :--- | :--- |
| **AUDIT-SEC-P2-01** | Low | `src/lib/email/resend.service.ts` L47 | Missing explicit confirmation of `data.id` | Potential unconfirmed delivery treated as success if Resend API returns unexpected response without error. |
| **AUDIT-SEC-P2-02** | Low | `src/modules/auth/auth.service.ts` L321–324 | Unsanitized `error.message` in failure log | Potential leakage of recipient email address to server logs if provider error text includes recipient address. |
| **AUDIT-SEC-P2-03** | Low–Med | `src/modules/auth/auth.service.ts` L316–319 | Unwrapped rollback DB update on email failure | If email dispatch fails AND database update fails, an unhandled 500 error is returned instead of generic response. |
| **AUDIT-SEC-P2-04** | Low | `src/modules/auth/auth.service.ts` L304 | String concatenation for reset URL assembly | Base URLs with existing query strings or fragments produce malformed URLs. |
| **AUDIT-SEC-P2-05** | Medium | `PRD.md` / `docs/` (Frontend Specifications) | Missing frontend reset-page security requirements | Lack of recorded specifications for `Referrer-Policy`, third-party script prohibition, and URL token stripping. |
| **AUDIT-SEC-P2-06** | Low | `src/config/env.ts` L42–58, L180–223 | Missing production validation for `EMAIL_FROM` | Empty or syntactically invalid `EMAIL_FROM` passes startup and fails on first dispatch. |
| **AUDIT-SEC-P2-07** | Info | `docs/...-REPORT.md` Section 5 | Test count documentation discrepancy (347 vs 351) | Report table understated test count; actual codebase executes and passes 351 tests. |

---

## 5. Exact Recommended Corrections

### 1. Robust Rollback Exception Handling (`AUDIT-SEC-P2-03`)
In `backend/src/modules/auth/auth.service.ts`:
```typescript
    } catch (error) {
      // Invalidate newly created token if email dispatch fails
      try {
        await prisma.passwordResetToken.update({
          where: { id: createdToken.id },
          data: { isUsed: true },
        });
      } catch (dbError) {
        console.error(
          '[Security Alert] Secondary failure: Unable to invalidate password reset token in database:',
          dbError instanceof Error ? dbError.message : 'Unknown database error'
        );
      }

      console.error(
        '[Security Alert] Password reset email dispatch failed. Reset token invalidated for user protection.'
      );

      return genericResponse;
    }
```

### 2. Resend Delivery Confirmation (`AUDIT-SEC-P2-01`)
In `backend/src/lib/email/resend.service.ts`:
```typescript
    if (error || !data?.id) {
      throw new Error(`Resend email delivery failed: ${error?.message || 'Missing provider message ID'}`);
    }

    return {
      messageId: data.id,
      success: true,
      timestamp: new Date(),
    };
```

### 3. URL Construction via WHATWG URL (`AUDIT-SEC-P2-04`)
In `backend/src/modules/auth/auth.service.ts`:
```typescript
    const resetUrlObj = new URL(env.PASSWORD_RESET_URL_BASE);
    resetUrlObj.searchParams.set('token', rawResetToken);
    const resetUrl = resetUrlObj.toString();
```

### 4. Production `EMAIL_FROM` Validation (`AUDIT-SEC-P2-06`)
In `backend/src/config/env.ts`:
```typescript
    const rawEmailFrom = typeof rawEnv.EMAIL_FROM === 'string' ? rawEnv.EMAIL_FROM.trim() : data.EMAIL_FROM;
    if (!rawEmailFrom || !rawEmailFrom.includes('@')) {
      errors.push({
        variable: 'EMAIL_FROM',
        message: 'EMAIL_FROM must be a valid, non-empty email address or display name format in production',
      });
    }
```

### 5. Frontend Security Specification Requirement (`AUDIT-SEC-P2-05`)
Record the 5 frontend reset-page requirements in `PRD.md` as mandatory prerequisites for the mobile/web reset screen.

---

## 6. Audit Conclusion

The Phase 2, Task 1 Password-Reset Email Delivery implementation is **APPROVED WITH CONDITIONS (PASS WITH CONDITIONS)**.

The core architecture, provider abstraction, token lifecycle security, and test coverage are robust and sound. The findings identified are non-blocking hardening recommendations that can be incorporated during routine maintenance or before the frontend reset interface is deployed.
