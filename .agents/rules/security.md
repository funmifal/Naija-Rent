# Security Standards — House Rental

This document defines the mandatory security rules, cryptographic standards, defense-in-depth requirements, and threat mitigations for the **House Rental** application across authentication, authorization, file storage, financial billing (Flutterwave), and AI pipelines.

---

## 1. Authentication Standards

### 1.1 Password Security & Hashing
- **Algorithm:** Passwords must be hashed using **Argon2id** (recommended) or **bcrypt** with a minimum work factor / salt rounds of 12.
- **Plain Text Ban:** Passwords must never be stored, logged, transmitted in URLs, or cached in plain text anywhere in the system.
- **Complexity Requirements:** Passwords must be validated on the backend:
  - Minimum 8 characters.
  - Must contain at least one uppercase letter, one lowercase letter, one number, and one symbol.
- **Response Exclusion:** Prisma queries returning `User` objects must exclude `passwordHash` by default using explicit `select` clauses or DTO transformations.

### 1.2 Access & Refresh Token Architecture
- **JWT Access Tokens:**
  - Short-lived lifespan: maximum **15 minutes**.
  - Payload must only include essential identifiers: `sub` (User ID), `role` (UserRole), and `email`.
  - Never place passwords, secrets, or PII into JWT payloads.
  - Signed using a high-entropy secret (`JWT_SECRET`, min 256 bits).
- **Refresh Tokens:**
  - Longer lifespan: **7 days** maximum.
  - Stored hashed in the database or Redis to allow immediate revocation on logout or compromise.
  - Signed using a distinct secret (`JWT_REFRESH_SECRET`).
  - **Token Rotation & Reuse Detection:** Every refresh request issues a new refresh token and invalidates the prior token. If an already-used refresh token is presented, immediately revoke all tokens in that user's session family (compromise response).
- **Logout:** Explicit logout must revoke the active refresh token on the server and clear tokens from client storage (`expo-secure-store`).

### 1.3 Password Reset Workflow
- Password reset tokens must be cryptographically random strings (`crypto.randomBytes(32).toString('hex')`).
- The database stores only the SHA-256 hash of the reset token.
- Expiration must be strictly limited to **15 minutes**.
- Once used, the token is permanently invalidated.
- Reset URLs must contain only the raw reset token as a query parameter (`?token=<token>`); user email, user ID, or PII must never be included.

### 1.4 Frontend Password Reset Page Security Requirements
When implementing the web or mobile password-reset screen, the following security requirements are mandatory:
1. **No Referrer Leakage:** The password-reset route/page must use `Referrer-Policy: no-referrer` to prevent leaking the reset URL or token to external origins via the HTTP `Referer` header.
2. **No Third-Party Resources:** The reset page must not load third-party analytics, trackers, marketing scripts, external fonts, unnecessary external images, or other external assets that could intercept the reset URL or token.
3. **No Persistent Raw-Token Storage:** The raw reset token must never be stored in `localStorage`, `sessionStorage`, unencrypted cookies, or analytics payloads.
4. **Remove Token from Visible URL:** Upon loading, the client script must extract the token into in-memory state and immediately remove the token parameter from the visible browser URL using the History API (`window.history.replaceState({}, document.title, window.location.pathname)`).
5. **Telemetry Redaction:** Any client-side error monitoring or telemetry tool (such as Sentry) must explicitly scrub reset-token query parameters and never transmit the raw token.

---

## 2. Authorization & Data Isolation

Authentication verifies identity; Authorization verifies permission. **All authorization rules must be strictly enforced on the backend.** The mobile UI hiding an action or button is not security.

### 2.1 Role-Based Access Control (RBAC)
- Supported roles: `TENANT`, `LANDLORD`, `AGENT`, `ADMIN`.
- Explicit middleware guards must verify roles on protected routes:
  - `requireAuth`: Validates JWT access token and attaches `req.user`.
  - `requireRole(UserRole.LANDLORD, UserRole.AGENT)`: Restricts property creation, editing, and listing management.
  - `requireRole(UserRole.ADMIN)`: Restricts user suspension, report moderation, and listing approval.

### 2.2 Privilege Escalation Prevention
- Public registration endpoints must only accept `TENANT`, `LANDLORD`, or `AGENT` roles.
- The `ADMIN` role can never be chosen via self-registration or profile update. Attempting to pass `role: "ADMIN"` in public registration must be rejected with `400 Bad Request`.
- Updating a user's role requires platform administrator authorization.

### 2.3 Property Ownership Verification (Preventing IDOR)
- **The Authenticated Context Rule:** A user's identity is derived strictly from `req.user.id` (from the verified JWT). Never trust an `ownerId` or `userId` passed in `req.body`, `req.query`, or headers.
- **Mutation Boundary:** Before any update, delete, status change, or image operation on a property, the backend must verify that the requesting user owns the property or is an admin:
  ```ts
  const property = await prisma.property.findUnique({
    where: { id: propertyId },
    select: { id: true, ownerId: true }
  });

  if (!property) {
    throw new NotFoundError('Property', propertyId);
  }

  if (property.ownerId !== req.user.id && req.user.role !== UserRole.ADMIN) {
    throw new ForbiddenError('You are not authorized to modify this property');
  }
  ```

### 2.4 Viewing Request & Favourites Isolation
- **Viewing Requests:**
  - Tenants can only view, create, and cancel viewing requests where `tenantId === req.user.id`.
  - Landlords/agents can only view, accept, or reject viewing requests where `property.ownerId === req.user.id`.
  - Direct object lookups must enforce this scope:
    ```ts
    const request = await prisma.viewingRequest.findFirst({
      where: { id: requestId, tenantId: req.user.id }
    });
    ```
- **Favourites:**
  - Users can only read, create, and delete favourites where `userId === req.user.id`.
  - Users can never view or manipulate another user's saved properties list.

---

## 3. Financial & Billing Security (Flutterwave Integration)

When handling financial transactions and Flutterwave payment flows, the following strict controls are mandatory:

### 3.1 Webhook Signature & Origin Verification
- Flutterwave webhooks are delivered via HTTP `POST` to `/api/v1/payments/webhook`.
- Every incoming webhook request must verify the `verif-hash` header against the server environment secret `FLUTTERWAVE_WEBHOOK_SECRET_HASH`.
- If the `verif-hash` header is missing or does not strictly match `FLUTTERWAVE_WEBHOOK_SECRET_HASH`, reject immediately with `401 Unauthorized` and log a security warning. Do not process the payload.

### 3.2 Server-Side Verification (Zero Trust of Webhook Data)
- Never credit an account or mark a rental payment as `SUCCESSFUL` solely on the basis of webhook payload fields.
- Always perform a server-to-server verification request back to Flutterwave:
  ```text
  GET https://api.flutterwave.com/v3/transactions/:id/verify
  Authorization: Bearer FLUTTERWAVE_SECRET_KEY
  ```
- Before marking the transaction as successful, verify three invariants:
  1. **Status Match:** Flutterwave API confirms `data.status === 'successful'`.
  2. **Amount Match:** `data.amount >= recordedPayment.amount` (prevents underpayment tampering).
  3. **Currency Match:** `data.currency === recordedPayment.currency` (strictly `NGN`).

### 3.3 Idempotency & Replay Attack Defense
- Every transaction is initialized with a unique, cryptographically random transaction reference (`tx_ref`), e.g., `HR-RENT-<uuid>-<timestamp>`.
- If a webhook or verification request is received for a `tx_ref` that is already marked `SUCCESSFUL`, respond with `200 OK` without re-processing, re-crediting, or firing duplicate receipts.
- Database unique constraints on `Payment.reference` and `Payment.flutterwaveTransactionId` prevent duplicate records.

### 3.4 PCI-DSS & Card Data Prohibition
- The mobile application and backend server must **never** receive, store, or transmit raw credit/debit card numbers, CVVs, or bank PINs.
- All payment collections occur through Flutterwave Standard Checkout or official Flutterwave SDK modals where payment credentials go directly to Flutterwave's PCI-DSS Level 1 certified servers.

---

## 4. AI Pipeline Security & Safety

When implementing AI search, listing generators, and fraud detection, enforce these defenses:

### 4.1 Prompt Injection Defense
- User search queries and property descriptions must never be concatenated directly into prompt strings.
- Use explicit delimiters (e.g. `"""USER_QUERY"""`) and strip potential instruction override phrases (e.g. "Ignore previous instructions", "System prompt:").
- Strictly instruct the model to operate as a structured information extraction engine only.

### 4.2 Data Leakage Prevention (Zero PII to LLM)
- Never forward authentication tokens, password hashes, payment card details, bank accounts, or private contact records (phone numbers, full names) to external AI/LLM endpoints.
- AI pipelines must only process sanitized property metadata (title, general area, bedrooms, amenities, asking price).

### 4.3 Output Validation & Structured Schemas
- Never blindly trust or execute raw AI outputs.
- All AI responses must be validated against strict Zod runtime schemas (e.g. `smartSearchSchema`, `generateDescriptionSchema`, `analyzeListingSchema`).
- Disallow execution of arbitrary code, HTML, or raw markdown links generated by AI outputs.

### 4.4 Rate Limiting & Token Budgeting
- Protect AI endpoints (`/api/v1/ai/*`) with dedicated rate limits (max 15 requests per minute per user/IP) to prevent financial exhaustion on token-based API billing and denial-of-service.
- Maintain an offline heuristic fallback mode so that search and recommendations function reliably even during LLM provider downtime or quota depletion.

### 4.5 Financial & Legal Advice Disclaimers
- AI neighborhood rent estimates and pricing insights must include an explicit disclaimer: *"AI estimates are market benchmarks for guidance only and do not constitute formal appraisals or legal valuation."*

---

## 5. Input Validation & API Protection

### 5.1 Strict Runtime Validation with Zod
- All request payloads (`req.body`, `req.params`, `req.query`) must be validated against Zod schemas before reaching business logic.
- Zod schemas must strip unexpected fields (or enforce `.strict()`) to prevent mass assignment vulnerabilities.
- Numbers, dates, and IDs must be validated:
  - Property price must be a positive integer or decimal.
  - Bedrooms and bathrooms must be positive integers within reasonable ranges (bedrooms 0-50).
  - Viewing request dates must be strictly in the future.
  - IDs must be validated as UUIDs or CUIDs.

### 5.2 HTTP Security Headers & CORS
- **Helmet:** Enable `helmet()` in Express to configure secure HTTP headers (HSTS, Content Security Policy, X-Content-Type-Options, Frameguard).
  - CSP must explicitly whitelist Flutterwave checkout frame sources (`checkout.flutterwave.com`).
- **CORS:** Restrict CORS origins to authorized mobile origins and management dashboard domains. Reject wildcard `*` origins with credentials in production.

### 5.3 Rate Limiting
Apply `express-rate-limit` to prevent brute force and denial-of-service:
- **Auth Routes (`/api/v1/auth/*`):** Max 5 failed attempts per 15 minutes per IP.
- **Payment Routes (`/api/v1/payments/*`):** Max 30 operations per 15 minutes per user/IP.
- **AI Routes (`/api/v1/ai/*`):** Max 15 requests per minute per user/IP.
- **Password Reset (`/api/v1/auth/forgot-password`):** Max 3 requests per hour per email/IP.
- **General API Routes:** Max 100 requests per minute per authenticated user / IP.

---

## 6. File Upload Security (Property Images)

1. **File Type Validation:** Never trust client-supplied file extensions or `Content-Type` headers alone. Inspect buffer magic bytes (using `file-type`) to verify legitimate JPEG, PNG, or WEBP images.
2. **File Size Limits:** Restrict image files to a maximum of **5 MB** per image.
3. **Count Limits:** Restrict property image uploads to a maximum of **10 images** per listing.
4. **Storage Isolation:** Do not store uploaded images directly on the application server disk. Upload directly to trusted cloud object storage (Cloudinary or AWS S3).
5. **Ownership Check Before Upload:** Verify the user owns the target property before uploading or associating any image record.
6. **Filename Sanitization:** Use generated UUIDs for cloud storage keys; never preserve the original client filename directly.

---

## 7. Secrets & Environment Configuration

- **Zero Hardcoded Secrets:** No API keys, passwords, database URLs, Flutterwave secrets, or token secrets may appear in source code or Git history.
- **Config Validation:** Environment variables must be validated on server startup using a Zod schema (`config.ts`). If required secrets are missing or malformed, the process must terminate immediately with a clear error.
- **Git Hygiene:** `.env`, `.env.local`, and `.env.production` must be listed in `.gitignore`. Provide `.env.example` with dummy values.
- **Mobile Storage:** On the mobile application, store access and refresh tokens exclusively in `expo-secure-store`. Never use unencrypted `AsyncStorage` or plain file storage for authentication tokens.

---

## 8. Error Handling & Logging Security

1. **Information Leakage Prevention:**
   - In production, error responses must return generic, safe messages. Never return database error strings, Prisma query dumps, or internal stack traces to the client.
2. **Log Sanitization:**
   - Loggers (such as Pino or Winston) must automatically redact sensitive fields: `password`, `passwordHash`, `token`, `refreshToken`, `authorization`, `creditCard`, `FLUTTERWAVE_SECRET_KEY`, `FLUTTERWAVE_WEBHOOK_SECRET_HASH`.
