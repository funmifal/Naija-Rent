---
name: integrate-flutterwave-payment
description: Repeatable workflow for integrating, verifying, and securing Flutterwave billing, checkout initialization, server-to-server verification, and webhook handling.
---

# Integrate Flutterwave Payment Workflow

## 1. When the Skill Should Be Used

Use this skill whenever you need to:
- Implement any financial transaction flow (annual/monthly rent payment, refundable caution deposit, tenant screening fee, viewing inspection fee).
- Set up or modify Flutterwave Standard Checkout initialization endpoints.
- Implement, secure, or audit Flutterwave webhook listeners (`POST /api/v1/payments/webhook`).
- Implement server-to-server payment verification and transaction reconciliation.
- Build mobile billing modals, fee breakdowns, and receipt generation features.

Do NOT use this skill for non-financial state mutations or general CRUD operations.

---

## 2. What Information Must Be Checked First

Before implementing payment workflows:
1. **Billing Rules:** Read `.agents/rules/billing-and-payments.md` for transaction lifecycles, fee breakdowns, and database models.
2. **Security Rules:** Read `.agents/rules/security.md` Section 3 ("Financial & Billing Security") for webhook signature verification, zero-trust verification, and idempotency rules.
3. **Environment Secrets:** Check `.env.example` to ensure `FLUTTERWAVE_PUBLIC_KEY`, `FLUTTERWAVE_SECRET_KEY`, and `FLUTTERWAVE_WEBHOOK_SECRET_HASH` are defined.
4. **Database Schema:** Verify the `Payment` model and `PaymentType` / `PaymentStatus` enums exist in `backend/prisma/schema.prisma`. If not, run `prisma-schema-change` first.

---

## 3. Preconditions

- PostgreSQL `Payment` table exists with unique constraints on `reference` and `flutterwaveTransactionId`.
- Authentication middleware (`authenticateToken`) is available to derive `userId`.
- Rate limiting middleware (`paymentRateLimiter`) is configured to prevent payment abuse.

---

## 4. Step-by-Step Workflow

### Step 1: Define Request & Response Zod Schemas
In `backend/src/modules/payment/payment.schema.ts`:
- Validate payment initialization payload:
  - `amount`: Positive number.
  - `paymentType`: Valid `PaymentType` enum (`RENT`, `SECURITY_DEPOSIT`, etc.).
  - `propertyId` / `viewingRequestId`: Valid UUIDs.
  - `redirectUrl`: Valid URL format (optional).
- Validate verification parameters (`reference` as string).

### Step 2: Implement Payment Initialization Service
In `backend/src/modules/payment/payment.service.ts`:
- Generate a unique, tamper-resistant transaction reference:
  ```ts
  const reference = `HR-${paymentType}-${crypto.randomBytes(6).toString('hex').toUpperCase()}-${Date.now()}`;
  ```
- Persist a new `Payment` record with `status: PENDING` in PostgreSQL.
- Call the Flutterwave standard payment API (`POST https://api.flutterwave.com/v3/payments`) with:
  - `tx_ref: reference`
  - `amount`, `currency: 'NGN'`
  - `customer: { email, name }`
  - `redirect_url`
  - `customizations: { title: 'House Rental Nigeria', ... }`
- Return the generated `reference` and Flutterwave `checkoutUrl`.

### Step 3: Implement Webhook Listener with Cryptographic Hash Check
In the payment controller & routes:
- Listen for `POST /api/v1/payments/webhook`.
- **Verify Header:** Inspect `req.headers['verif-hash']`.
  - If `verif-hash !== config.FLUTTERWAVE_WEBHOOK_SECRET_HASH`, terminate immediately with `401 Unauthorized`.
- Extract `event === 'charge.completed'`, `data.tx_ref`, and `data.id`.

### Step 4: Perform Server-to-Server Zero-Trust Verification
Never trust webhook or client payload fields directly:
- Call Flutterwave's verification endpoint:
  ```text
  GET https://api.flutterwave.com/v3/transactions/:id/verify
  Authorization: Bearer FLUTTERWAVE_SECRET_KEY
  ```
- Verify the 3 mandatory invariants:
  1. `data.status === 'successful'`
  2. `data.amount >= paymentRecord.amount` (prevents price manipulation)
  3. `data.currency === paymentRecord.currency` (strictly `NGN`)

### Step 5: Enforce Idempotency & Mutate State
- Check if `paymentRecord.status === 'SUCCESSFUL'`. If already marked successful, return `200 OK` without duplicate processing.
- Update `Payment` record in a transaction:
  - `status = SUCCESSFUL`
  - `flutterwaveTransactionId = String(data.id)`
  - `paymentMethod = data.payment_type`
  - `paidAt = new Date()`
- If payment represents rent, update `Property.status = RENTED` or update the viewing request status accordingly.

### Step 6: Connect Mobile Checkout Experience
In `mobile/src/components/billing/PaymentModal.tsx`:
- Render itemized invoice breakdown:
  - Annual/Monthly Rent
  - Caution / Security Deposit (10%)
  - Agreement & Service Fee
  - Total Due in Nigerian Naira (`₦`)
- Provide payment method choices: Debit Card, Bank Transfer, USSD.
- Display *"Secured by Flutterwave • 256-bit bank-grade encryption"* trust badge.
- Open Flutterwave Checkout modal/link and handle return callback.
- Display digital receipt on success with transaction reference and date.

### Step 7: Write Automated Financial Security Tests
In `backend/tests/integration/payment.test.ts`:
- **Positive Test:** Initialize payment, complete verification, confirm `status: SUCCESSFUL`.
- **Underpayment Attack Test:** Simulate webhook with `amount: 500` for a `₦3,500,000` rental. Verify transaction is flagged as `FAILED`.
- **Webhook Tamper Test:** Send webhook with missing or wrong `verif-hash`. Verify `401 Unauthorized`.
- **Replay Attack Test:** Deliver the same successful webhook payload twice. Verify state is not mutated twice and duplicate receipts are not issued.

---

## 5. Files or Systems Likely to Be Affected

- `backend/prisma/schema.prisma`
- `backend/src/config/index.ts`
- `backend/src/modules/payment/payment.schema.ts`
- `backend/src/modules/payment/payment.service.ts`
- `backend/src/modules/payment/payment.controller.ts`
- `backend/src/modules/payment/payment.routes.ts`
- `mobile/src/components/billing/PaymentModal.tsx`
- `mobile/src/screens/tenant/BillingHistoryScreen.tsx`
- `.env.example`

---

## 6. Validation Requirements

- `verif-hash` header is validated on every webhook request.
- Verified amount strictly matches or exceeds recorded database amount.
- Verified currency is strictly `NGN`.
- Unique constraints prevent duplicate transaction references.
- No raw credit/debit card numbers or bank PINs touch application servers (PCI-DSS compliance).

---

## 7. Testing Requirements

- Verify payment initialization returns unique `tx_ref` and valid checkout link.
- Verify server-to-server call is executed before confirming status.
- Verify duplicate webhook deliveries return `200 OK` idempotently without side effects.
- Verify unauthorized webhooks (wrong or missing secret hash) are rejected with `401`.

---

## 8. Completion Criteria

- [ ] Payment initialization, verification, webhook, and history routes implemented.
- [ ] Cryptographic webhook verification active.
- [ ] Value-matching invariants strictly enforced.
- [ ] Mobile checkout modal displays itemized fee breakdown and security badges.
- [ ] Automated security and idempotency tests pass.

---

## 9. Common Mistakes to Avoid

- **Trusting the Client:** Marking a payment successful simply because the mobile app navigated to a "Success" screen.
- **Trusting Webhook Payload Data:** Directly updating the database using the webhook request body without performing a server-to-server `transactions/:id/verify` call.
- **Ignoring Currency:** Forgetting to check that `data.currency === 'NGN'` (allowing fraudsters to pay in a depreciated currency).
- **Ignoring Underpayment:** Verifying `status === 'successful'` without checking `data.amount >= recordedAmount`.
- **Missing Webhook Hash Check:** Leaving `/payments/webhook` open without verifying the `verif-hash` header.
