---
name: feature-slice-verification
description: Mandatory 7-step quality, security, and completeness verification checklist to run before declaring any feature slice complete.
---

# Feature Slice Verification Workflow

## 1. When the Skill Should Be Used

Use this skill:
- At the conclusion of every feature slice implementation (e.g., Phase 2 Authentication, Phase 3 Property Management, Phase 4 Discovery, Phase 5 Viewing Requests).
- Before declaring any feature slice complete.
- Before opening a pull request or merging code to `main`.
- Whenever auditing the codebase for compliance with PRD and AGENTS.md.

---

## 2. What Information Must Be Checked First

Before running verification:
1. **Target Feature Scope:** Identify the specific slice being completed from `AGENTS.md` Section 6 ("Build Strategy").
2. **PRD Acceptance Criteria:** Review `PRD.md` Section 24 ("Acceptance Criteria") and relevant Functional Requirements.
3. **Definition of Done:** Read `AGENTS.md` Section 32 ("Definition of Complete") and `PRD.md` Section 21 ("Definition of Done").
4. **Git Status:** Run `git status` to inspect all modified and created files.

---

## 3. Preconditions

- Feature code, database changes, API routes, mobile screens, and automated tests for the slice have been authored.
- Development database and backend server are operational for verification.

---

## 4. Step-by-Step Workflow

### Step 1: Acceptance Criteria Verification
Compare implementation directly against `PRD.md`:
- Verify every user story and functional requirement in the slice is satisfied.
- Check that no out-of-scope features (e.g., payments, video calls, agreements) were accidentally introduced.
- Confirm that required business logic rules are enforced (e.g. duplicate favourite prevention, viewing request status rules).

### Step 2: Security & Authorization Audit
Perform a defensive security check:
- **Server-Side Enforcement:** Confirm authorization is enforced in backend services, not just hidden in mobile UI.
- **Ownership Verification:** Verify that update, delete, and manage endpoints verify resource ownership against `req.user.id`.
- **Input Validation:** Confirm all request bodies, query parameters, and route parameters are validated using Zod schemas.
- **Data Leakage Check:** Confirm passwords, tokens, and internal stack traces are excluded from API responses.

### Step 3: Type Checking Verification
Run TypeScript compiler check across both applications:
```bash
# Backend type check
cd backend && npx tsc --noEmit

# Mobile type check
cd ../mobile && npx tsc --noEmit
```
- **Criteria:** Zero TypeScript errors. No use of `any` or unjustified type casting.

### Step 4: Linting & Code Quality Check
Run the linter and formatting checks:
```bash
# Backend lint
cd backend && npm run lint

# Mobile lint
cd ../mobile && npm run lint
```
- **Criteria:** Zero lint errors or warnings. Remove all `console.log` statements and temporary debug code.

### Step 5: Automated Test Suite Execution
Run the full automated test suite:
```bash
# Run backend tests (unit, integration, security)
cd backend && npm test

# Run mobile tests (if configured)
cd ../mobile && npm test
```
- **Criteria:** 100% of tests pass. Both happy path and rejection paths (validation failure, 401 unauthenticated, 403 unauthorized) must be tested.

### Step 6: Mobile UI & State Verification (If Slice Affects Mobile)
If the slice includes mobile screens, verify:
- **Loading State:** Activity indicator or skeleton loader displays during data fetching.
- **Empty State:** Standardized `EmptyState` component renders when data is empty.
- **Error State:** Friendly error message and retry button display on network failure.
- **Success State:** Populated content renders properly.
- **Responsive Layout:** Safe areas respected; touch targets >= 44x44 dp.

### Step 7: Documentation & Completion Report
- Update `README.md` if the slice introduced new setup instructions, environment variables, or commands.
- Update `.env.example` if new environment variables were added.
- Generate a standardized feature slice report:
  ```text
  Feature Slice: [Slice Name, e.g. Phase 3 — Property Management]
  Status: VERIFIED & COMPLETE

  PRD Requirements Verified:
  - FR-03: Property Listings CRUD
  - FR-14: Landlord Property Management
  - FR-08: Favourites

  Verification Checks:
  - Acceptance Criteria: PASSED
  - Security & Authorization: PASSED (Ownership verified, IDOR tested)
  - Type Check (tsc): PASSED (0 errors)
  - Lint Check: PASSED (0 errors)
  - Automated Tests: PASSED (18/18 tests passing)
  - Mobile UI States: PASSED (Loading, Empty, Error, Success verified)
  - Documentation: UPDATED
  ```

---

## 5. Files or Systems Likely to Be Affected

- `backend/tests/**`
- `mobile/tests/**`
- `README.md`
- `.env.example`
- Bug fixes across affected controllers, services, or screens.

---

## 6. Validation Requirements

- Zero failing tests.
- Zero TypeScript errors across both backend and mobile.
- Zero linting errors.
- 100% compliance with PRD acceptance criteria for the slice.

---

## 7. Testing Requirements

- Unit tests for services and business logic.
- Integration tests for API endpoints.
- Security tests for authorization and role boundaries.
- Component rendering tests for mobile states.

---

## 8. Completion Criteria

- [ ] All 7 steps of this verification workflow have been executed.
- [ ] No known bugs, failing tests, or unhandled edge cases remain.
- [ ] Documentation and environment examples are current.
- [ ] Completion report is generated and shared.

---

## 9. Common Mistakes to Avoid

- **Declaring Done on Screen Creation:** Marking a feature complete because a UI screen was coded, before the API, validation, error handling, or tests are finished.
- **Testing Only Happy Paths:** Forgetting to test what happens when an unauthorized user attempts the action or sends invalid data.
- **Leaving Broken Tests Behind:** Skipping or commenting out failing tests to make the build pass.
- **Skipping Type Checking:** Assuming code works without verifying with `tsc --noEmit`.
- **Forgetting Documentation:** Adding new environment variables (e.g. cloud storage credentials) without updating `.env.example`.
