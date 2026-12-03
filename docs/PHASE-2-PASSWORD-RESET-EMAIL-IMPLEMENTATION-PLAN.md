# House Rental — Phase 2, Task 1: Password-Reset Email Delivery Implementation Plan

**Date:** 2026-11-23  
**Project:** House Rental  
**Phase:** Phase 2 — Operations & Data Reliability  
**Task:** Production Password-Reset Email Delivery  
**Mode:** READ-ONLY INSPECTION AND IMPLEMENTATION PLAN  
**Status:** **AWAITING USER APPROVAL**  
**Final Verdict:** **READY FOR USER APPROVAL**

---

## 1. Executive Summary & Existing Implementation Findings

### 1.1. Context & Motivation
During the Phase 1 audit, finding `AUTH-HIGH-01` confirmed that while the backend implements a cryptographically secure password-reset protocol—storing SHA-256 token hashes, enforcing single-use tokens, revoking all active refresh sessions upon reset, and stripping `debugResetToken` in production (`NODE_ENV=production`)—**there is currently zero transactional email dispatch infrastructure**. 

In production, when a legitimate user requests a password reset via `POST /api/v1/auth/forgot-password`, the backend returns HTTP 200 with the generic message:
> `"If that email address is associated with an account, password reset instructions have been sent."`

However, because no email is dispatched, users who forget their passwords are permanently locked out of their accounts.

### 1.2. Existing Codebase Inspection
A line-by-line inspection of the active authentication pipeline was performed:

1. **Route Layer (`backend/src/modules/auth/auth.routes.ts`):**
   - `POST /api/v1/auth/forgot-password` (lines 44–49): Protected by `passwordResetRateLimiter` (5 requests / 1 hour / IP) and validated against `forgotPasswordSchema` (`email: z.string().email()`).
   - `POST /api/v1/auth/reset-password` (lines 51–56): Protected by `passwordResetRateLimiter` and validated against `resetPasswordSchema` (`token: z.string().min(1)`, `newPassword: passwordSchema`).
2. **Service Layer (`backend/src/modules/auth/auth.service.ts`):**
   - `forgotPassword()` (lines 260–302):
     - Normalizes input: `email.trim().toLowerCase()`.
     - Queries user: `prisma.user.findUnique({ where: { email } })`.
     - Returns generic response immediately if `!user || user.isSuspended` (mitigating basic account enumeration).
     - Invalidates prior unused tokens: `prisma.passwordResetToken.updateMany({ where: { userId, isUsed: false }, data: { isUsed: true } })`.
     - Generates 32-byte raw token: `generateRawResetToken()` in `src/utils/token.ts` (`crypto.randomBytes(32).toString('hex')` = 64 hex characters, 256-bit entropy).
     - Hashes raw token: `hashToken(rawResetToken)` (`crypto.createHash('sha256').update(raw).digest('hex')`).
     - Computes expiration: `expiresAt = new Date(Date.now() + env.PASSWORD_RESET_EXPIRATION_MINUTES * 60 * 1000)` (15 minutes).
     - Persists token record to SQLite `password_reset_tokens` table.
     - **Missing Step:** Never invokes any mailer or external dispatch service.
     - Appends `{ debugResetToken: rawResetToken }` strictly when `NODE_ENV === 'development' || NODE_ENV === 'test'`.
   - `resetPassword()` (lines 307–340):
     - Computes candidate hash: `hashToken(input.token)`.
     - Queries token record: `prisma.passwordResetToken.findUnique({ where: { tokenHash: candidateHash } })`.
     - Validates: `!tokenRecord || tokenRecord.isUsed || tokenRecord.expiresAt < new Date()`.
     - Hashes new password with Argon2id (`@node-rs/argon2`).
     - Executes atomic Prisma transaction:
       1. Updates user password hash.
       2. Marks token `isUsed: true` (single-use enforcement).
       3. Revokes all active refresh tokens (`isRevoked: true`).
3. **Database Layer (`backend/prisma/schema.prisma`):**
   - `PasswordResetToken` model: contains `id`, `userId`, `tokenHash` (`@unique`), `isUsed` (`@default(false)`), `expiresAt`, `createdAt`.
   - Composite index `@@index([userId, isUsed, expiresAt])` is already optimal.
4. **Dependencies (`backend/package.json`):**
   - No email libraries (`nodemailer`, `resend`, `@sendgrid/mail`, `@aws-sdk/client-ses`) are installed.
5. **Environment Configuration (`backend/src/config/env.ts`):**
   - `PASSWORD_RESET_EXPIRATION_MINUTES` is defined (defaults to 15).
   - No email provider keys, SMTP settings, or frontend reset base URLs are defined.

---

## 2. Proposed Email Service Architecture

Following the existing design pattern established in `backend/src/lib/storage.ts` (which cleanly separates `IStorageService`, `CloudinaryStorageService`, and `MockStorageService`), the email service will be structured as an abstracted, swappable provider interface in `backend/src/lib/email/`.

```mermaid
flowchart TD
    subgraph Controller & Service Layer
        AR["AuthRoutes: POST /auth/forgot-password"] --> AC["AuthController.forgotPassword"]
        AC --> AS["AuthService.forgotPassword"]
    end

    subgraph Token & Database
        AS --> TG["token.ts: generateRawResetToken() & hashToken()"]
        AS --> DB[("Prisma: password_reset_tokens (tokenHash)")]
    end

    subgraph Email Abstraction Layer
        AS --> EMS["IEmailService.sendPasswordResetEmail()"]
        EMS --> ET["EmailTemplates: HTML & Plain-Text Generator"]
        EMS --> EP{"Provider Selection (env.EMAIL_PROVIDER)"}
    end

    subgraph Providers
        EP -->|resend| RP["ResendEmailService (REST API)"]
        EP -->|smtp| SP["SmtpEmailService (Nodemailer)"]
        EP -->|mock (dev/test)| MP["MockEmailService (In-Memory Queue)"]
    end

    RP --> EXT1["External Inbox (SendGrid / Resend)"]
    SP --> EXT2["External SMTP Relay (AWS SES / Google Workspace)"]
    MP --> TST["Automated Test Assertions"]
```

### 2.1. Module Structure
```text
backend/src/lib/email/
├── email.interface.ts          # Core IEmailService interface & DTO definitions
├── email.templates.ts          # Responsive HTML & accessibility plain-text templates
├── resend.service.ts           # Resend HTTP API provider implementation
├── smtp.service.ts             # Nodemailer / standard SMTP provider implementation
├── mock.service.ts             # In-memory mock provider for testing & offline dev
└── index.ts                    # Factory & exported singleton (emailService)
```

### 2.2. Service Interface (`email.interface.ts`)
```ts
export interface SendEmailOptions {
  to: string;
  subject: string;
  html: string;
  text: string;
}

export interface SendPasswordResetOptions {
  to: string;
  recipientName: string;
  resetUrl: string;
  expiresInMinutes: number;
}

export interface SendEmailResult {
  messageId: string;
  success: boolean;
  timestamp: Date;
}

export interface IEmailService {
  sendEmail(options: SendEmailOptions): Promise<SendEmailResult>;
  sendPasswordResetEmail(options: SendPasswordResetOptions): Promise<SendEmailResult>;
}
```

---

## 3. Provider Recommendation & Justification

We evaluated four industry-standard delivery approaches for the House Rental platform (operating in Nigeria with mobile and web clients):

| Evaluation Criteria | Option A: Resend (Recommended Primary) | Option B: Nodemailer + SMTP (Recommended Fallback) | Option C: SendGrid API | Option D: AWS SES |
| :--- | :--- | :--- | :--- | :--- |
| **API Mechanism** | High-performance HTTPS REST API | Standard SMTP (TCP Socket 587/465) | HTTPS REST API | AWS SDK / HTTPS REST API |
| **Deliverability** | Exceptional (Modern SPF/DKIM/DMARC) | Dependent on upstream SMTP host | High, but aggressive IP blocking history | High, but complex sandboxing |
| **Developer Experience** | Clean, minimal payload (`resend` SDK or native `fetch`) | Universal, zero vendor lock-in | Complex SDK, legacy documentation | Verbose AWS IAM & credential setup |
| **Free Tier / Pilot** | 3,000 emails/month free (100/day) | Varies by provider | 100 emails/day free | 62,000/month if hosted on EC2 |
| **Latency** | Sub-300ms via HTTPS | 800ms–2.5s via SMTP handshake | Sub-400ms via HTTPS | Sub-300ms via HTTPS |
| **Dependency Footprint** | Extremely light (or native `fetch`) | Medium (`nodemailer`, `@types/nodemailer`) | Heavy (`@sendgrid/mail`) | Very heavy (`@aws-sdk/client-ses`) |

### Recommendation
1. **Primary Recommendation: Resend (`EMAIL_PROVIDER="resend"`)**
   - Modern, transactional email platform with best-in-class deliverability and DX.
   - Can be integrated using the official lightweight SDK (`resend`) or directly using Node 20's built-in `fetch` to keep external dependencies minimal.
   - Ideal for the upcoming production beta.
2. **Secondary Adapter: Nodemailer / Standard SMTP (`EMAIL_PROVIDER="smtp"`)**
   - Provide an SMTP adapter alongside Resend. If the operations team decides to route mail through AWS SES SMTP, Postmark, Mailgun, or a corporate Google Workspace account, they simply set `EMAIL_PROVIDER="smtp"` without altering application code.
3. **Automated Testing & Offline Dev: In-Memory Mock (`EMAIL_PROVIDER="mock"`)**
   - Used automatically in tests and local development when third-party credentials are not configured. Stores sent emails in a private array (`mockEmails: SendEmailOptions[]`) inspectable by automated test suites.

---

## 4. Required Environment Variables

The following environment variables will be added to `backend/src/config/env.ts` and `backend/.env.example`:

| Variable Name | Type | Default | Required in Production? | Description |
| :--- | :--- | :--- | :--- | :--- |
| `EMAIL_PROVIDER` | `enum('resend', 'smtp', 'mock')` | `'mock'` | **YES** (Must be `'resend'` or `'smtp'`) | Active email delivery engine. |
| `EMAIL_FROM` | `string` | `'House Rental <noreply@houserental.ng>'` | **YES** | Sender name and verified sender address. |
| `RESEND_API_KEY` | `string` | `undefined` | Required if `EMAIL_PROVIDER === 'resend'` | API authentication token from Resend dashboard. |
| `SMTP_HOST` | `string` | `undefined` | Required if `EMAIL_PROVIDER === 'smtp'` | SMTP server hostname (e.g. `email-smtp.eu-west-1.amazonaws.com`). |
| `SMTP_PORT` | `number` | `587` | Optional (defaults to 587) | SMTP port (587 for STARTTLS, 465 for TLS). |
| `SMTP_SECURE` | `boolean` | `false` | Optional (false for port 587, true for port 465) | Whether to use direct TLS. |
| `SMTP_USER` | `string` | `undefined` | Required if `EMAIL_PROVIDER === 'smtp'` | SMTP username. |
| `SMTP_PASS` | `string` | `undefined` | Required if `EMAIL_PROVIDER === 'smtp'` | SMTP password. |
| `PASSWORD_RESET_URL_BASE` | `string.url()` | `'http://localhost:3000/reset-password'` | **YES** (Must use `https://` or approved mobile deep-link scheme) | Base URL for password reset web page or mobile app screen. |

### Production Validation Rules in `backend/src/config/env.ts`
When `NODE_ENV === 'production'`:
1. `EMAIL_PROVIDER === 'mock'` is **strictly forbidden** (fails fast on startup).
2. If `EMAIL_PROVIDER === 'resend'`, `RESEND_API_KEY` must be provided, non-empty, and must not match development placeholders (`dev-api-key`, etc.).
3. If `EMAIL_PROVIDER === 'smtp'`, `SMTP_HOST`, `SMTP_USER`, and `SMTP_PASS` must be provided and non-empty.
4. `PASSWORD_RESET_URL_BASE` must start with `https://` or an approved deep-link prefix (`houserental://`). HTTP is strictly rejected.
5. Error messages map only `{ variable, message }`, never leaking API keys or SMTP passwords.

---

## 5. Reset Email Template & Reset-Link Construction

### 5.1. URL Construction
The password reset link is constructed as:
```ts
const resetUrl = `${env.PASSWORD_RESET_URL_BASE}?token=${encodeURIComponent(rawResetToken)}&email=${encodeURIComponent(user.email)}`;
```
- Parameters:
  - `token`: The raw 64-character unhashed reset token (`rawResetToken`).
  - `email`: The recipient's email address (pre-populates the email field on mobile/web forms for convenience and verification).

### 5.2. Email Content & Anti-Phishing Advisory
The email provides both a responsive HTML layout and an RFC-compliant plain-text version:
- **Header:** House Rental branding and clean typography.
- **Greeting:** Personalized greeting with recipient name: `Hi ${recipientName},`.
- **Context:** Clearly explains that a password reset was requested for their House Rental account.
- **Call-to-Action:** Prominent button linking to `resetUrl`.
- **Fallback URL:** Plain text link printed for copy-pasting.
- **Security Alerts:**
  - Notice of 15-minute expiration: *"This password reset link is valid for 15 minutes only and can only be used once."*
  - Anti-hijacking disclaimer: *"If you did not request a password reset, please ignore this email or contact support. Your password will remain unchanged and your account is secure."*
  - No sensitive data: The email template **never includes passwords, session keys, or database IDs**.

---

## 6. Frontend-Independent Reset URL Configuration

The House Rental system targets both a React Native / Expo mobile app and potential web clients. The design accommodates both without backend coupling:

1. **Web Reset Flow:**
   - Operator sets `PASSWORD_RESET_URL_BASE="https://app.houserental.ng/reset-password"`.
   - Resulting link: `https://app.houserental.ng/reset-password?token=...&email=...`
2. **Mobile Deep-Linking Flow:**
   - If using universal links (Apple Universal Links / Android App Links), the web URL automatically redirects and launches the mobile application directly to the reset screen.
   - If using custom URI schemes, operator sets `PASSWORD_RESET_URL_BASE="houserental://reset-password"`.
   - Resulting link: `houserental://reset-password?token=...&email=...`
3. **Environment Isolation:**
   - The backend is agnostic to the frontend technology; it simply appends URL-encoded query parameters to the configured base URL.

---

## 7. Email Delivery Failure & Timing Attack Strategy

### 7.1. Account Enumeration vs. Error Reporting Trade-off
Under the existing implementation, requesting a password reset for a non-existent email returns HTTP 200 with the generic success message.

If an email dispatch error occurs for an existing user:
- **Flawed Approach A (Throwing 500 on send failure):** If existing users trigger HTTP 500 when the mailer is down, but non-existent users return HTTP 200, an attacker can enumerate registered email addresses by observing status codes.
- **Flawed Approach B (Silently ignoring send failure and returning 200):** The user receives a success response, waits for an email that was never dispatched, and leaves a dangling, valid reset token in the database.

### 7.2. Recommended Secure Failure Handling
1. **Try-Catch Email Dispatch Block:**
   ```ts
   try {
     await emailService.sendPasswordResetEmail({
       to: user.email,
       recipientName: user.name,
       resetUrl,
       expiresInMinutes: env.PASSWORD_RESET_EXPIRATION_MINUTES,
     });
   } catch (error) {
     // Rollback: Invalidate the newly created reset token immediately
     await prisma.passwordResetToken.update({
       where: { id: createdToken.id },
       data: { isUsed: true },
     });
     
     // Log error with sanitized details (never logging the raw token)
     console.error('❌ Failed to dispatch password reset email:', error instanceof Error ? error.message : error);

     // Re-throw as a generic service error or return generic response
     throw new InternalServerError('Unable to process password reset request at this time. Please try again later.');
   }
   ```
2. **Timing Attack Normalization:**
   - When a user is not found, introduce a synthetic asynchronous delay (`crypto.randomBytes` or constant-time sleep) roughly matching database query + token generation time (~50–80ms), ensuring response times between existing and non-existent users are indistinguishable to timing analysis.
3. **Token Rollback:**
   - If email dispatch fails, the token is marked `isUsed: true` immediately so an un-emailed token cannot be intercepted or brute-forced.

---

## 8. Proposed Changes by File

### 8.1. New Files to Create
1. `backend/src/lib/email/email.interface.ts`: Interface definitions (`IEmailService`, `SendEmailOptions`, `SendPasswordResetOptions`).
2. `backend/src/lib/email/email.templates.ts`: Plain-text and HTML template generators with responsive styling and security notices.
3. `backend/src/lib/email/mock.service.ts`: In-memory mock service storing sent emails for test verification.
4. `backend/src/lib/email/resend.service.ts`: Resend API integration (using `resend` SDK or native `fetch`).
5. `backend/src/lib/email/smtp.service.ts`: Nodemailer SMTP integration.
6. `backend/src/lib/email/index.ts`: Factory exporting the configured `emailService` singleton.
7. `backend/tests/email-service.test.ts`: Dedicated test suite verifying templates, mock recording, provider validation, and failure handling.

### 8.2. Existing Files to Modify
1. `backend/package.json`:
   - Add `resend` (or `nodemailer` + `@types/nodemailer`).
   - Add `"test:email": "DATABASE_URL=\"file:./test.db\" NODE_ENV=test ts-node --transpile-only tests/email-service.test.ts"`.
   - Update `"test"` script to include `tests/email-service.test.ts`.
2. `backend/src/config/env.ts`:
   - Add `EMAIL_PROVIDER`, `EMAIL_FROM`, `RESEND_API_KEY`, `SMTP_*`, `PASSWORD_RESET_URL_BASE` to schema.
   - Add production conditional validation ensuring valid non-placeholder email configuration when `NODE_ENV === 'production'`.
3. `backend/src/modules/auth/auth.service.ts`:
   - Inject `emailService`.
   - Update `forgotPassword()` to construct `resetUrl`, invoke `emailService.sendPasswordResetEmail()`, and handle dispatch failures with token rollback.
   - Retain `debugResetToken` strictly for development and test environments (`NODE_ENV !== 'production'`).
4. `backend/.env.example`:
   - Document all email configuration variables with clear setup guidance for developers and DevOps engineers.
5. `backend/tests/auth.test.ts`:
   - Update password-reset tests to assert that `emailService.getLastSentEmail()` received the expected reset link with valid token parameters.

---

## 9. Testing & Verification Strategy

The implementation will be verified through three levels of automated testing:

1. **Unit Tests (`tests/email-service.test.ts`):**
   - Verify `email.templates.ts`: HTML and text templates render correct user names, 15-minute expiration text, and properly encoded reset URLs.
   - Verify `MockEmailService`: Records sent emails, tracks count, allows clearing and querying recent messages.
   - Verify `env.ts` validation: Production fails if `EMAIL_PROVIDER === 'mock'`, or if `RESEND_API_KEY` is missing when provider is `'resend'`.
   - Verify URL construction: Query parameters are properly escaped against special characters in tokens or emails.
2. **Integration Tests (`tests/auth.test.ts`):**
   - `POST /auth/forgot-password` dispatches email through `MockEmailService`.
   - Assert sent email contains a valid raw reset token whose SHA-256 hash matches the database record in `password_reset_tokens`.
   - Complete `POST /auth/reset-password` using the token extracted from the mock email.
   - Verify failure rollback: When `emailService.sendPasswordResetEmail` throws an error, the token in the database is invalidated and no active token remains.
3. **Regression Tests:**
   - Re-run all 16 existing test suites (331 tests) to verify 100% pass rate and zero regressions.
   - Verify `tsc --noEmit` and `eslint` pass with 0 errors.

---

## 10. Implementation Sequence

When approved by the user, execution will follow this ordered plan:

```mermaid
flowchart TD
    Step1["1. Install Dependencies (resend or nodemailer)"] --> Step2["2. Create Email Interfaces & Templates (src/lib/email/)"]
    Step2 --> Step3["3. Implement Mock, Resend, and SMTP Services"]
    Step3 --> Step4["4. Update Environment Schema in env.ts & .env.example"]
    Step4 --> Step5["5. Integrate emailService into AuthService.forgotPassword"]
    Step5 --> Step6["6. Add Unit & Integration Tests (tests/email-service.test.ts)"]
    Step6 --> Step7["7. Run Full Test Suite (17 Suites) & Typecheck/Lint"]
    Step7 --> Step8["8. Produce Phase 2 Task 1 Completion Report"]
```

---

## 11. Risks and Unresolved Decisions

### Unresolved Decision 1: Preferred Email Provider
- **Decision Needed from User:** Does the team prefer **Resend** (modern developer-first REST API) or **Nodemailer / SMTP** (generic SMTP provider compatible with any host)?
- **Recommendation:** Implement the `IEmailService` factory supporting both. Default to Resend for managed cloud delivery, with SMTP available out-of-the-box.

### Unresolved Decision 2: Production Reset URL
- **Decision Needed from User:** What will be the production domain or deep-link scheme for password reset? (e.g. `https://app.houserental.ng/reset-password` vs `houserental://reset-password`).
- **Recommendation:** Configure `PASSWORD_RESET_URL_BASE` as a required environment variable in production, allowing deployment teams to configure either web or mobile app deep links without code changes.

---

## 12. Final Plan Verdict

```text
================================================================================
   PLAN VERDICT: READY FOR USER APPROVAL
================================================================================
```

The architecture is fully designed, respects existing security boundaries, introduces zero breaking changes, and provides a clear, verifiable roadmap. No source code has been modified during this read-only planning task.
