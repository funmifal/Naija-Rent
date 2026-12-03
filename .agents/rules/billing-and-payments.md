# Billing & Payment Rules — House Rental

This document defines the architectural standards, business rules, Flutterwave gateway integration specifications, and financial data modeling for billing in the **House Rental** application.

---

## 1. Core Principles

1. **Flutterwave as Primary Payment Gateway:** All digital payment processing (rent payments, caution deposits, screening fees, application fees) in Nigeria is handled through Flutterwave Standard Checkout.
2. **Currency Standard:** All amounts are denominated in Nigerian Naira (`NGN` / `₦`) with two decimal places.
3. **Zero Raw Card Data:** The application never collects, stores, or handles credit card numbers, CVVs, or bank PINs directly. All collection happens via Flutterwave's PCI-DSS Level 1 compliant interface.
4. **Double-Verification (Zero Trust):** A transaction is never declared successful based on client or webhook reports alone; the backend must independently verify the transaction via Flutterwave's server API.
5. **Idempotent Ledger:** Every transaction record has an immutable reference (`tx_ref`). Replay attacks, duplicate webhooks, or retry attempts must never double-credit or create duplicate transactions.

---

## 2. Transaction Lifecycle

```mermaid
sequenceDiagram
    autonumber
    actor Tenant as Tenant (Mobile App)
    participant Backend as Express Backend
    participant DB as PostgreSQL (Prisma)
    participant FLW as Flutterwave API

    Tenant->>Backend: POST /api/v1/payments/initialize (propertyId, amount, type)
    Backend->>Backend: Generate unique tx_ref (HR-RENT-<UUID>)
    Backend->>DB: Create Payment record (status: PENDING)
    Backend->>FLW: POST /v3/payments (tx_ref, amount, NGN, redirectUrl, customer)
    FLW-->>Backend: Return checkout link
    Backend-->>Tenant: Return checkoutUrl & reference

    Tenant->>FLW: Tenant completes payment (Card / Transfer / USSD)
    FLW->>Backend: Webhook POST /api/v1/payments/webhook (header: verif-hash)
    Backend->>Backend: Verify verif-hash against FLUTTERWAVE_WEBHOOK_SECRET_HASH
    Backend->>FLW: GET /v3/transactions/:id/verify (Bearer SecretKey)
    FLW-->>Backend: Returns verified transaction details (status, amount, currency)

    Backend->>Backend: Assert: status==successful, amount>=recorded, currency==NGN
    Backend->>DB: Update Payment (status: SUCCESSFUL, paidAt: now)
    Backend->>DB: Update Property / ViewingRequest state if applicable
    Backend-->>FLW: 200 OK (Acknowledge webhook)
    Tenant->>Backend: GET /api/v1/payments/verify/:reference
    Backend-->>Tenant: Return verified receipt data
```

---

## 3. Database Entity Specifications

### 3.1 Enums
```prisma
enum PaymentType {
  RENT
  APPLICATION_FEE
  VIEWING_FEE
  SECURITY_DEPOSIT
}

enum PaymentStatus {
  PENDING
  SUCCESSFUL
  FAILED
  CANCELLED
}
```

### 3.2 Payment Model
```prisma
model Payment {
  id                       String        @id @default(uuid())
  userId                   String        @map("user_id")
  propertyId               String?       @map("property_id")
  viewingRequestId         String?       @map("viewing_request_id")
  amount                   Decimal       @db.Decimal(12, 2)
  currency                 String        @default("NGN")
  paymentType              PaymentType   @map("payment_type")
  status                   PaymentStatus @default(PENDING)
  reference                String        @unique // tx_ref: HR-RENT-XXXXX
  flutterwaveTransactionId String?       @unique @map("flutterwave_transaction_id")
  paymentMethod            String?       @map("payment_method") // card, banktransfer, ussd
  metadata                 Json?
  paidAt                   DateTime?     @map("paid_at")
  createdAt                DateTime      @default(now()) @map("created_at")
  updatedAt                DateTime      @updatedAt @map("updated_at")

  user     User      @relation(fields: [userId], references: [id], onDelete: Restrict)
  property Property? @relation(fields: [propertyId], references: [id], onDelete: SetNull)

  @@index([userId, status])
  @@index([propertyId])
  @@index([status, createdAt(sort: Desc)])
  @@map("payments")
}
```

---

## 4. Fee & Invoice Breakdown Rules

When presenting rental invoices to tenants:
1. **Base Annual/Monthly Rent:** Asking price set by landlord.
2. **Refundable Caution / Security Deposit:** Standard 10% of annual rent (or specific property rule).
3. **Legal & Agreement Service Fee:** Standard transparent flat fee or capped percentage.
4. **Itemized Transparency:** The mobile interface must clearly display each component before triggering payment. Never bundle hidden charges into a single obscure total.

---

## 5. Security & Verification Requirements

1. **Webhook Signature Header:** Check `req.headers['verif-hash'] === config.FLUTTERWAVE_WEBHOOK_SECRET_HASH`.
2. **Value Matching:** Ensure verified amount from Flutterwave is `>=` internal recorded payment amount.
3. **Currency Invariant:** Verify currency is strictly `NGN`.
4. **Idempotent Response:** If `Payment.status === 'SUCCESSFUL'` already, return `200 OK` without side effects.
5. **No Client Trust:** Client reporting "payment successful" must trigger backend verification before granting access or issuing receipts.

---

## 6. Mobile Checkout UX Rules

1. **Checkout Modal / Screen:** Display clear summary with property thumbnail, title, landlord name, and fee breakdown.
2. **Payment Method Choices:** Offer Debit Card, Bank Transfer, and USSD.
3. **Security Badges:** Display *"Secured by Flutterwave"* and 256-bit SSL trust indicators.
4. **Receipt Generation:** Upon successful verification, generate an in-app receipt with transaction reference, date, amount, and download/share actions.
