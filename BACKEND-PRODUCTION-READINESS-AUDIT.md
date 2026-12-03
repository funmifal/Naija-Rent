# House Rental — Backend Production-Readiness Audit Report

**Date:** 2026-11-23  
**Audit Type:** Comprehensive Read-Only Production-Readiness Audit  
**Roles:** Senior Backend Architect, Senior Backend Security Engineer, and DevOps Engineer  
**Status:** **READ-ONLY AUDIT COMPLETE — NO IMPLEMENTATION PERFORMED**  
**Final Verdict:** **NOT READY FOR PRODUCTION** (Deployment Blocked Pending Remediation)

---

## 1. Executive Summary

This report delivers an exhaustive, independent production-readiness evaluation of the **House Rental** backend codebase. 

While the application features strong architectural foundations—including strict input validation via Zod, complete Role-Based Access Control (RBAC), Argon2id password hashing, rotating refresh token families, dual-tier address privacy, a crash-safe storage deletion outbox (FR-14), and a passing suite of 289 integration tests across 10 modules—**passing tests do not equate to production readiness**.

Our read-only audit revealed **5 Critical**, **6 High**, **7 Medium**, and **3 Low/Informational** findings across security, reliability, infrastructure, and operational domains. 

### Critical Blockers at a Glance
1. **Insecure Secret Fallbacks:** In production (`NODE_ENV=production`), `JWT_SECRET`, `JWT_REFRESH_SECRET`, and `CLOUDINARY_*` credentials define hardcoded development defaults. If omitted in production environment variables, the server boots silently with publicly known development secrets, allowing universal authentication token forgery.
2. **Silent RAM Mock Storage Fallback:** If Cloudinary credentials are omitted in production, the storage service silently activates in-memory mock storage, accumulating raw 5MB image buffers in Node.js heap memory until an Out-Of-Memory (OOM) crash terminates the process and destroys all uploaded images.
3. **Database Architecture & Concurrency Bottlenecks:** SQLite operates in default rollback journal mode without Write-Ahead Logging (`WAL`) or busy timeouts, causing immediate `SQLITE_BUSY: database is locked` errors under concurrent traffic. Furthermore, running SQLite in stateless cloud containers (Kubernetes, ECS, Cloud Run) risks catastrophic data wipeout on container redeployment.
4. **Missing Production Email Delivery for Password Recovery:** When `NODE_ENV=production`, `debugResetToken` is stripped from responses (as required), but no email dispatch service (SendGrid, AWS SES, Resend) is integrated. Users who forget passwords are permanently locked out of their accounts.
5. **Unprotected File Uploads & Public Search Endpoints:** Rate limiting protects only authentication routes. Authenticated upload endpoints and public property discovery have zero rate limiting, allowing rapid Cloudinary storage/bandwidth quota exhaustion and database resource starvation.
6. **Unstructured Console Logging & Missing Process Handlers:** Logs are emitted via raw `console.*` with emojis, lacking structured JSON fields, timestamps, or request correlation IDs (`X-Request-ID`). `server.ts` lacks handlers for `unhandledRejection` and `uncaughtException`, causing unmonitored crashes.

**Verdict:** The backend is **NOT READY FOR PRODUCTION**. Resolving the identified deployment blockers is mandatory prior to live traffic cutover.

---

## 2. Audit Scope and Methodology

### 2.1. Audit Methodology
The audit followed a zero-modification, evidence-based code and configuration inspection:
1. **Static Code Analysis:** Manual line-by-line inspection of all configuration files, middleware, utility libraries, modules, routers, controllers, services, and tests.
2. **Configuration & Environment Verification:** Inspection of environment schemas, secret validation, `.env.example`, `.gitignore`, and build manifests.
3. **Failure-Mode Analysis:** Modeling realistic production failure scenarios (process crashes, network timeouts, concurrent race conditions, slow external dependencies, OOM events).
4. **Constraint Reconciliation:** Verification of compatibility with documented project rules (`AGENTS.md`, `PRD.md`, `.agents/rules/*`, `docs/DATABASE-DESIGN.md`).

### 2.2. Audit Scopes
- **Scope A:** Environment Variables, Secrets & Configuration Management
- **Scope B:** Authentication, Session Lifecycle, RBAC & Privacy
- **Scope C:** Rate Limiting, Abuse Prevention & Denial-of-Service Defense
- **Scope D:** Object Storage, Image Upload Pipeline & Background Schedulers
- **Scope E:** Database Reliability, Concurrency, Migrations & Integrity
- **Scope F:** API Security, HTTP Headers, Error Handling & Payloads
- **Scope G:** Logging, Diagnostics, Health Checks & Observability
- **Scope H:** Deployment, Process Management & Infrastructure
- **Scope I:** Application Reliability, Transactions & Background Tasks
- **Scope J:** Testing Architecture, Database Isolation & Quality Assurance

---

## 3. Existing Architecture Summary

The House Rental backend is currently structured as follows:
- **Runtime & Language:** Node.js 20 LTS, TypeScript 5.3.3.
- **Web Framework:** Express 4.18.3 with Helmet 8.3.0 and CORS 2.8.5.
- **Database Layer:** SQLite (`dev.db`) driven by Prisma ORM 5.10.2.
- **Validation Engine:** Zod 3.22.4 runtime boundary validation.
- **Authentication:** Dual-token system with 15-minute JWT access tokens and 7-day cryptographically random SHA-256 hashed refresh tokens with family reuse detection.
- **Password Security:** Argon2id with 64MB memory cost, 3 iterations, 4 threads (`@node-rs/argon2`).
- **Media Storage:** Cloudinary SDK 2.11.0 with transactional deletion outbox (`StorageDeletionOutbox`) and 15-minute maintenance scheduler (`StorageMaintenanceScheduler`).
- **Concurrency Control:** In-process mutex (`propertyUploadMutex = new KeyedAsyncMutex()`) for per-property serialization.
- **Test Suite:** 10 integration suites executing 289 assertions via `ts-node`.

---

## 4. Comprehensive Findings Grouped by Severity

### 4.1. CRITICAL SEVERITY (Production Blockers)

#### Finding SEC-CRIT-01: Insecure Development Secret Fallbacks in Production Environment
- **Scope:** Scope A (Environment Variables and Secrets)
- **Component:** `backend/src/config/env.ts`, lines 13–26
- **Risk Type:** Universal Authentication Bypass & Secret Exposure
- **Vulnerability Description:**  
  The Zod environment schema provides hardcoded default values for `JWT_SECRET`, `JWT_REFRESH_SECRET`, `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, and `CLOUDINARY_API_SECRET`:
  ```ts
  JWT_SECRET: z.string().min(32).default('dev_jwt_access_secret_key_at_least_32_chars_long_1234567890'),
  JWT_REFRESH_SECRET: z.string().min(32).default('dev_jwt_refresh_secret_key_at_least_32_chars_long_1234567890'),
  ```
  The schema has **no conditional requirement** verifying that non-default secrets are provided when `NODE_ENV === 'production'`.
- **Realistic Failure Scenario:**  
  An operator deploys the application to production and sets `NODE_ENV=production` but omits `JWT_SECRET` in the cloud environment. The application starts without errors. An attacker crafts a JWT with `{ sub: "admin-id", role: "ADMIN" }`, signs it with the known default string `dev_jwt_access_secret_key_at_least_32_chars_long_1234567890`, and gains full administrator control over all listings, users, and moderation queues.
- **Practical Recommendation:**  
  Add a Zod `.refine()` rule to `envSchema` requiring high-entropy, distinct, non-default strings for `JWT_SECRET` and `JWT_REFRESH_SECRET`, and requiring non-empty Cloudinary credentials whenever `NODE_ENV === 'production'`. Fail fast with an exit code 1 if violated.
- **Production Blocker:** **YES**

---

#### Finding REL-CRIT-02: Silent Production Fallback to Heap Mock Storage Causing OOM Crashes and Permanent Data Loss
- **Scope:** Scope D (File Upload and Object Storage)
- **Component:** `backend/src/lib/storage.ts`, lines 40–55; `backend/src/config/env.ts`, lines 24–26
- **Risk Type:** Denial of Service (OOM) & Irretrievable Data Loss
- **Vulnerability Description:**  
  `CloudinaryStorageService` automatically activates in-memory mock storage if `env.CLOUDINARY_CLOUD_NAME === 'development-cloud'`. Because `env.ts` defaults `CLOUDINARY_CLOUD_NAME` to `'development-cloud'`, missing credentials in production silently activate mock mode. In mock mode, every binary upload is stored in a JavaScript `Map<string, { buffer: Buffer }>` allocated in V8 heap memory.
- **Realistic Failure Scenario:**  
  In production, users upload property listings with multiple 5MB photos. Because mock storage holds raw binary buffers in Node.js process RAM, memory consumption continuously escalates. After ~150–200 uploads, Node.js exhausts the default 1.4GB heap limit and crashes (`FATAL ERROR: Ineffective mark-compacts near heap limit Allocation failed - JavaScript heap out of memory`). Upon restart, all images stored in the in-memory map are permanently lost.
- **Practical Recommendation:**  
  In `storage.ts`, throw a fatal startup error if `NODE_ENV === 'production'` and mock mode conditions are met. Mock storage must be strictly restricted to `NODE_ENV === 'test'` or explicit local development flags.
- **Production Blocker:** **YES**

---

#### Finding DAT-CRIT-03: SQLite Architecture Unsuited for Cloud Production (Single-Writer Locks & Ephemeral Disk Data Loss)
- **Scope:** Scope E (Database Reliability)
- **Component:** `backend/prisma/schema.prisma` (`provider = "sqlite"`), `backend/prisma/dev.db`
- **Risk Type:** Permanent Database Loss & High Concurrency Lockouts
- **Vulnerability Description:**  
  SQLite is an embedded, single-file database. It has two fatal incompatibilities with standard cloud production environments:
  1. **Ephemeral Filesystem Data Loss:** Modern cloud hosting (Kubernetes, AWS ECS, Google Cloud Run, Heroku) uses immutable, ephemeral container filesystems. Any container restart, auto-scaling event, or deployment rollout destroys the local disk, permanently wiping `dev.db` and all user data.
  2. **Concurrency Limitations:** SQLite permits only **one writer at a time** across the entire database file. Under concurrent multi-user load, write transactions lock the entire database file, causing cascading request timeouts.
- **Realistic Failure Scenario:**  
  The application is deployed to a cloud container without persistent host volume attachments. A minor configuration update triggers a zero-downtime rolling deployment. The old container terminates, the new container starts with an empty SQLite database, and all registered users, listings, and viewing requests vanish permanently.
- **Practical Recommendation:**  
  Transition from SQLite to PostgreSQL (`provider = "postgresql"` in `schema.prisma`) as mandated by PRD Section 4 before public production launch. If a single-instance VPS deployment is temporarily used, the SQLite database must be placed on a persistent volume with automated continuous off-site replication (e.g., Litestream to AWS S3).
- **Production Blocker:** **YES**

---

### 4.2. HIGH SEVERITY (Deployment Blockers)

#### Finding AUTH-HIGH-01: Missing Production Email Dispatch for Password Recovery (User Lockout)
- **Scope:** Scope B (Authentication and Authorization)
- **Component:** `backend/src/modules/auth/auth.service.ts`, lines 295–302
- **Risk Type:** Operational Failure / Irreversible User Lockout
- **Vulnerability Description:**  
  In `AuthService.forgotPassword`, when `NODE_ENV === 'production'`, `debugResetToken` is correctly stripped from the API response to prevent token leakage. However, there is **zero email service integration** (no SendGrid, AWS SES, Resend, or Nodemailer) to deliver the generated reset token to the user.
- **Realistic Failure Scenario:**  
  A registered landlord forgets their account password and clicks "Forgot Password" on the mobile application. The backend returns HTTP 200 with the generic message `"If that email address is associated with an account, password reset instructions have been sent."` However, no email is sent. The landlord cannot obtain the token, cannot call `/api/v1/auth/reset-password`, and is permanently locked out of their listings and business account.
- **Practical Recommendation:**  
  Implement a dedicated notification/email service (`IEmailService`) that dispatches password reset links containing the raw token via a trusted SMTP or transactional email API provider when running in production.
- **Production Blocker:** **YES**

---

#### Finding DOS-HIGH-02: Missing Rate Limiting on Media Uploads, Search Discovery, and Reports
- **Scope:** Scope C (Rate Limiting and Abuse Protection)
- **Component:** `backend/src/modules/property/property.routes.ts`, `backend/src/modules/report/report.routes.ts`, `backend/src/app.ts`
- **Risk Type:** Cloudinary Financial Exhaustion & Denial of Service (DoS)
- **Vulnerability Description:**  
  Rate limiting middleware (`authRateLimiter`, `passwordResetRateLimiter`) is applied exclusively to authentication endpoints. There is **no rate limiting** on:
  - Binary image uploads (`POST /api/v1/properties/:id/images` and `POST /api/v1/properties/:id/images/stage`).
  - Public search discovery (`GET /api/v1/properties`).
  - Fraud reporting (`POST /api/v1/reports`).
  - Direct host inquiries (`POST /api/v1/properties/:id/contact`).
- **Realistic Failure Scenario:**  
  An attacker creates a free landlord account and scripts a tool sending 5,000 upload requests with 5MB JPEG images to the staging endpoint. Because each request uploads to Cloudinary without rate throttling, Cloudinary bandwidth and storage limits are exhausted within minutes, resulting in account suspension and massive overage charges.
- **Practical Recommendation:**  
  1. Add an `uploadRateLimiter` allowing at most 10 file uploads per user/IP per 15-minute window.
  2. Add an `apiRateLimiter` globally on `/api/v1/` allowing 100 requests per minute per IP.
  3. Add a `searchRateLimiter` on `GET /api/v1/properties` allowing 30 search queries per minute per IP.
- **Production Blocker:** **YES**

---

#### Finding DAT-HIGH-03: Missing SQLite WAL Mode and Busy Timeout Configuration
- **Scope:** Scope E (Database Reliability)
- **Component:** `backend/src/lib/prisma.ts`, lines 23–32
- **Risk Type:** Database Lockups (`SQLITE_BUSY`) Under Concurrent Traffic
- **Vulnerability Description:**  
  When connecting to SQLite, `connectDatabase()` connects Prisma and runs `SELECT 1`, but **never configures PRAGMA settings**. By default, SQLite operates in rollback journal mode with a 0ms busy timeout. In rollback mode, any active write locks all readers, and any active read locks all writers.
- **Realistic Failure Scenario:**  
  A tenant executes a property search (reading from `properties`) at the exact millisecond a landlord uploads an image (writing to `property_images`). Because WAL mode is not enabled and busy timeout is 0, the read or write query instantly fails with `PrismaClientKnownRequestError: SQLITE_BUSY: database is locked`, causing HTTP 500 errors for real users.
- **Practical Recommendation:**  
  In `connectDatabase()` in `backend/src/lib/prisma.ts`, execute SQLite PRAGMA initialization:
  ```ts
  await prisma.$executeRawUnsafe('PRAGMA journal_mode = WAL;');
  await prisma.$executeRawUnsafe('PRAGMA busy_timeout = 5000;');
  await prisma.$executeRawUnsafe('PRAGMA synchronous = NORMAL;');
  ```
- **Production Blocker:** **YES**

---

#### Finding OPS-HIGH-04: Missing Unhandled Promise Rejection and Uncaught Exception Crash Handlers
- **Scope:** Scope H (Deployment and Infrastructure)
- **Component:** `backend/src/server.ts`, lines 48–50
- **Risk Type:** Abrupt Process Crashes Without Diagnostics or Graceful Teardown
- **Vulnerability Description:**  
  `backend/src/server.ts` registers handlers for OS termination signals (`SIGTERM`, `SIGINT`), but **fails to register process handlers for `unhandledRejection` or `uncaughtException`**. In Node.js 20, unhandled promise rejections terminate the process with a non-zero exit code.
- **Realistic Failure Scenario:**  
  A background timer or asynchronous event in a third-party library encounters an unhandled network error. Node.js immediately aborts the process without logging structured error diagnostics, without stopping `storageMaintenanceScheduler`, and without closing active database connections.
- **Practical Recommendation:**  
  Add top-level process event listeners in `server.ts`:
  ```ts
  process.on('unhandledRejection', (reason: unknown) => {
    console.error('CRITICAL: Unhandled Promise Rejection:', reason);
    void handleShutdown('unhandledRejection');
  });
  process.on('uncaughtException', (error: Error) => {
    console.error('CRITICAL: Uncaught Exception:', error);
    void handleShutdown('uncaughtException');
  });
  ```
- **Production Blocker:** **YES**

---

#### Finding LOG-HIGH-05: Unstructured Console Logging in Place of Observability Framework
- **Scope:** Scope G (Logging and Monitoring)
- **Component:** Entire backend codebase (`console.log`, `console.warn`, `console.error`)
- **Risk Type:** Blindness During Production Outages & Security Incidents
- **Vulnerability Description:**  
  The backend relies exclusively on standard `console.*` output containing emoji decorations (`🗄️`, `🚀`, `❌`). There is no structured JSON logging, no log levels (`debug`, `info`, `warn`, `error`), and no context propagation (e.g. `requestId`, `userId`, `ip`, `responseTimeMs`).
- **Realistic Failure Scenario:**  
  In production, multiple users encounter intermittent HTTP 500 errors. Operations engineers cannot aggregate or filter logs in Datadog, AWS CloudWatch, or Grafana Loki because error messages are multi-line unstructured strings interspersed across concurrent requests without correlation IDs.
- **Practical Recommendation:**  
  Replace `console.*` with a high-performance structured JSON logger (e.g. `pino` or `winston`). Implement HTTP request logging middleware (e.g. `pino-http`) that outputs single-line JSON log events tagged with `requestId`, `method`, `url`, `statusCode`, and `durationMs`.
- **Production Blocker:** **YES**

---

#### Finding TEST-HIGH-06: Test Suite Executes Against Shared Development Database Without Isolation
- **Scope:** Scope J (Testing and Quality Assurance)
- **Component:** `backend/package.json`, line 12; `backend/prisma/dev.db`
- **Risk Type:** Development Data Corruption & Flaky Test Execution
- **Vulnerability Description:**  
  The `npm test` script executes integration tests against the active development database file (`backend/prisma/dev.db`). There is no isolated test database file (e.g. `test.db`) or in-memory SQLite database configured for automated test runs.
- **Realistic Failure Scenario:**  
  A developer prepares listing fixtures in their local development environment. They run `npm test`. The test suite runs teardown routines that execute `deleteMany` across users, properties, and viewing requests, obliterating the developer's local testing data. Conversely, pre-existing development data causes unexpected unique constraint collisions during test assertions.
- **Practical Recommendation:**  
  Update `backend/package.json` and test configuration to set `DATABASE_URL="file:./test.db"` during test execution. Add pre-test migration deployment (`npx prisma migrate deploy`) and ensure the test database is isolated from development environments.
- **Production Blocker:** **YES**

---

### 4.3. MEDIUM SEVERITY (Non-Blocking Prior to Single-Instance Pilot, Blocking for Scale)

#### Finding ARCH-MED-01: Process-Local Mutex Precludes Multi-Instance Horizontal Scaling
- **Scope:** Scope A & Scope D
- **Component:** `backend/src/modules/property/property.service.ts`, lines 31–52 (`propertyUploadMutex = new KeyedAsyncMutex()`)
- **Risk Type:** Concurrency Race Conditions Under Clustered Deployment
- **Description:**  
  `propertyUploadMutex` serializes concurrent photo uploads and staged image cleanup using an in-memory JavaScript `Map`. This lock is strictly process-local. If the application is deployed with multiple Node.js processes (e.g. PM2 cluster mode or multiple container replicas behind a load balancer), processes do not share this mutex.
- **Impact & Failure Scenario:**  
  Under horizontal scaling, a landlord on Pod A submitting pending edits can race with background cleanup on Pod B, leading to orphaned image proposals.
- **Recommendation:**  
  Document the explicit requirement that House Rental must run as a **single-instance deployment** until distributed locking (e.g., Redis Redlock or PostgreSQL advisory locks `pg_advisory_xact_lock`) is implemented.

---

#### Finding MEM-MED-02: Multer MemoryStorage Buffering Entire File Payloads into V8 Heap
- **Scope:** Scope D (File Upload and Object Storage)
- **Component:** `backend/src/middleware/upload.ts`, line 52 (`multer.memoryStorage()`)
- **Risk Type:** High Memory Pressure Under Concurrent Multipart Uploads
- **Description:**  
  `multer.memoryStorage()` buffers incoming file uploads entirely in memory before executing magic byte validation or forwarding to Cloudinary. 
- **Impact & Failure Scenario:**  
  If 20 landlords simultaneously upload 5MB property photos, 100MB+ of uncompressed buffer memory is allocated in the Node.js heap. In a 512MB RAM cloud container, concurrent uploads can trigger sudden OOM process kills.
- **Recommendation:**  
  Use `multer.diskStorage()` to write uploads to a temporary directory (`/tmp`) with automatic cleanup, or use direct streaming pipeline uploads (`cloudinary.uploader.upload_stream`).

---

#### Finding OPS-MED-03: Missing Shutdown Timeout Causing Indefinite Hangs During Deployment Rollouts
- **Scope:** Scope H (Deployment and Infrastructure)
- **Component:** `backend/src/server.ts`, lines 32–46 (`handleShutdown`)
- **Risk Type:** Deployment Pipeline Timeouts & Unclean Process Termination
- **Description:**  
  When `SIGTERM` or `SIGINT` is received, `handleShutdown` invokes `server.close(...)` and waits for all active connections to terminate before exiting. It does not set a forced termination timeout.
- **Impact & Failure Scenario:**  
  If an HTTP client holds open a persistent HTTP keep-alive connection or is uploading a large file on a slow cellular connection, `server.close` hangs indefinitely. The container orchestrator waits until its grace period expires (e.g. 30 seconds) and terminates the process with an abrupt `SIGKILL`, aborting in-flight database transactions.
- **Recommendation:**  
  Add a forced exit timer during graceful shutdown:
  ```ts
  setTimeout(() => {
    console.error('Forced shutdown: active connections failed to close in time.');
    process.exit(1);
  }, 10000).unref();
  ```

---

#### Finding SEC-MED-04: Missing Request Correlation ID (`X-Request-ID`) Propagation Middleware
- **Scope:** Scope F (API Security)
- **Component:** `backend/src/app.ts`, line 36
- **Risk Type:** Inability to Trace Request Flow Across Distributed Logs
- **Description:**  
  While `X-Request-ID` is whitelisted in CORS headers, Express does not have middleware that generates or assigns a request ID if the incoming request omits it.
- **Impact & Failure Scenario:**  
  When investigating user-reported errors or fraud incidents, engineers cannot trace a user's action from mobile network logs to backend server logs.
- **Recommendation:**  
  Add lightweight correlation ID middleware:
  ```ts
  app.use((req, res, next) => {
    const id = req.headers['x-request-id'] || randomUUID();
    req.id = id;
    res.setHeader('X-Request-ID', id);
    next();
  });
  ```

---

#### Finding MON-MED-05: Health Check Endpoint Lacks Storage and Outbox Backlog Visibility
- **Scope:** Scope G (Logging and Monitoring)
- **Component:** `backend/src/routes/health.routes.ts`, lines 7–36
- **Risk Type:** Silent Degradation of Background Maintenance and Storage Services
- **Description:**  
  `GET /api/v1/health` checks database connectivity via `SELECT 1`, but does not inspect Cloudinary API availability, `StorageDeletionOutbox` backlog count, or `StorageMaintenanceScheduler` health status.
- **Impact & Failure Scenario:**  
  If Cloudinary credentials expire or API rate limits are exceeded, outbox records accumulate silently. The `/health` endpoint continues reporting HTTP 200 `healthy`, preventing automated alerts from triggering.
- **Recommendation:**  
  Add a deep health check endpoint (`/api/v1/health/deep` or `/api/v1/health/ready`) that verifies Cloudinary reachability and reports outbox queue length and scheduler execution timestamps.

---

#### Finding PERF-MED-06: Database Read Query on Every Authenticated Request for Suspension Check
- **Scope:** Scope B (Authentication and Authorization)
- **Component:** `backend/src/middleware/auth.ts`, lines 44–52
- **Risk Type:** Unnecessary Database Query Amplification
- **Description:**  
  `requireAuth` queries `prisma.user.findUnique` on every authenticated request to check `isSuspended`. While this guarantees immediate account suspension enforcement, it introduces a database query on 100% of authenticated traffic.
- **Impact & Failure Scenario:**  
  Under heavy concurrent browsing, SQLite read query volume scales directly with request count, increasing lock contention on the single database file.
- **Recommendation:**  
  Implement a short-lived in-memory LRU cache (e.g. 30–60 seconds TTL) for user suspension status, or use an event-driven cache invalidation pattern when an admin suspends a user.

---

#### Finding INF-MED-07: Absence of Production Containerization Setup (Dockerfile)
- **Scope:** Scope H (Deployment and Infrastructure)
- **Component:** Repository Root & `backend/`
- **Risk Type:** Configuration Drift & Unreproducible Deployments
- **Description:**  
  The project contains no `Dockerfile`, `.dockerignore`, or container deployment manifests.
- **Impact & Failure Scenario:**  
  Deploying to production requires manual host configuration, exposing the deployment to Node.js version mismatches, missing system libraries, and permission inconsistencies.
- **Recommendation:**  
  Create an optimized, non-root, multi-stage production `Dockerfile` using Node.js 20 Alpine and `dumb-init`.

---

### 4.4. LOW & INFORMATIONAL SEVERITY

#### Finding CFG-LOW-01: Discrepancy Between Root and Backend `.env.example` Templates
- **Scope:** Scope A (Environment Variables and Secrets)
- **Component:** `/.env.example` vs `/backend/.env.example`
- **Description:**  
  Root `.env.example` uses `JWT_EXPIRES_IN` and `JWT_REFRESH_EXPIRES_IN`, whereas `backend/src/config/env.ts` and `backend/.env.example` use `JWT_ACCESS_EXPIRATION` and `JWT_REFRESH_EXPIRATION_DAYS`.
- **Recommendation:**  
  Synchronize root `.env.example` with backend schema naming conventions to avoid confusion.

---

#### Finding PERF-LOW-02: Missing HTTP Response Compression Middleware
- **Scope:** Scope F (API Security)
- **Component:** `backend/src/app.ts`
- **Description:**  
  The Express pipeline does not include `compression` middleware.
- **Recommendation:**  
  Add `compression()` to `app.ts` to gzip large JSON search and list responses, reducing mobile bandwidth consumption.

---

#### Finding TEST-LOW-03: Sequential Script-Based Test Runner Lacks Standard Framework Capabilities
- **Scope:** Scope J (Testing and Quality Assurance)
- **Component:** `backend/package.json`, line 12
- **Description:**  
  `npm test` chains 10 independent `ts-node` executions with `&&`. It lacks standard features like parallel execution, code coverage reporting, or test filtering.
- **Recommendation:**  
  Migrate test suites to a standard runner like Vitest or Jest.

---

## 5. Production Deployment Blockers Summary

The following 8 findings strictly block production launch:

1. **SEC-CRIT-01:** Permissive default secrets in `env.ts` (`JWT_SECRET`, `JWT_REFRESH_SECRET`, `CLOUDINARY_*`).
2. **REL-CRIT-02:** Silent production fallback to RAM mock storage on missing Cloudinary credentials.
3. **DAT-CRIT-03:** SQLite database architecture unsuited for ephemeral cloud containers and single-writer bottlenecks.
4. **AUTH-HIGH-01:** Lack of transactional email dispatch for password reset tokens in production.
5. **DOS-HIGH-02:** Absence of rate limiting on image uploads, discovery search, and reporting endpoints.
6. **DAT-HIGH-03:** Missing SQLite WAL mode (`PRAGMA journal_mode = WAL;`) and busy timeout configuration.
7. **OPS-HIGH-04:** Missing `unhandledRejection` and `uncaughtException` process event handlers.
8. **LOG-HIGH-05:** Raw unstructured console logging without log levels or correlation IDs.

---

## 6. Recommended Remediation Order

To transition the backend efficiently to production readiness, execute remediations in three structured phases:

```mermaid
flowchart TD
    subgraph Phase 1: Security & Stability (Immediate)
        P1A["Fix env.ts Secret Fallbacks & Require Cloudinary in Prod (SEC-CRIT-01, REL-CRIT-02)"]
        P1B["Configure SQLite WAL Mode & Busy Timeout (DAT-HIGH-03)"]
        P1C["Add Upload, Search, and Global Rate Limiters (DOS-HIGH-02)"]
        P1D["Add Process Crash Handlers in server.ts (OPS-HIGH-04)"]
    end

    subgraph Phase 2: Operations & Data (Pre-Launch)
        P2A["Implement Email Dispatch Service for Password Reset (AUTH-HIGH-01)"]
        P2B["Implement Structured JSON Logging with Correlation IDs (LOG-HIGH-05, SEC-MED-04)"]
        P2C["Isolate Test Database test.db (TEST-HIGH-06)"]
        P2D["Add Graceful Shutdown Timeout (OPS-MED-03)"]
    end

    subgraph Phase 3: Infrastructure & Scale (Target Architecture)
        P3A["Migrate Database from SQLite to PostgreSQL (DAT-CRIT-03)"]
        P3B["Implement Distributed Locking for Multi-Instance Scale (ARCH-MED-01)"]
        P3C["Containerize Backend with Production Dockerfile (INF-MED-07)"]
        P3D["Add Deep Health Checks & Metrics (MON-MED-05)"]
    end

    Phase 1 --> Phase 2 --> Phase 3
```

---

## 7. Current Deployment Limitations

Until the target architecture (PostgreSQL and distributed locking) is deployed, any initial production pilot is subject to the following **mandatory operational constraints**:

1. **Strictly Single-Instance:** The backend **MUST run on exactly one OS process / container instance**. Running multiple instances will cause mutex lock bypasses and concurrent race conditions.
2. **Persistent Storage Mount Required:** If deployed in a container, the SQLite database file path must reside on an attached persistent block storage volume (not ephemeral container storage and not network NFS).
3. **Mandatory Persistent Backups:** Continuous offsite replication (e.g. Litestream to AWS S3) must be active to prevent catastrophic data loss from disk failure.
4. **Environment Variables Enforced:** Real, high-entropy secrets and verified Cloudinary credentials must be injected into the environment.

---

## 8. Final Readiness Verdict

```text
================================================================================
   FINAL READINESS VERDICT: NOT READY FOR PRODUCTION
================================================================================
```

The House Rental backend exhibits clean modular architecture and complete functional coverage across all PRD MVP requirements. However, due to critical security risks in production environment configuration, lack of password recovery email delivery, absence of upload rate limiting, SQLite concurrency and container ephemerality risks, and unhandled process crashes, the backend **cannot be approved for production deployment in its current state**.

Remediation of the Phase 1 and Phase 2 blockers listed above is required to achieve production readiness.
