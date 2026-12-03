# AGENTS.md — House Rental

## 1. Project Overview

House Rental is a mobile rental-property application.

The application connects tenants with landlords and property agents.

Tenants can:

- Create an account.
- Search rental properties.
- Filter and sort properties.
- View property details.
- Save properties.
- Request property viewings.
- Manage viewing requests.
- Receive notifications.

Landlords and agents can:

- Create property listings.
- Upload property images.
- Edit and manage listings.
- Set property availability.
- Receive and manage viewing requests.

The project must follow `PRD.md` as the product source of truth.

---

## 2. Source of Truth

Before starting any implementation:

1. Read `PRD.md`.
2. Read this `AGENTS.md`.
3. Read the applicable files inside `.agents/rules/`.
4. Read applicable skills inside `.agents/skills/`, when they exist.
5. Inspect the existing project structure before changing files.
6. Understand the current implementation state.

Do not assume that a feature exists because it is described in the PRD.

Do not invent product requirements without clearly identifying the change as a proposed requirement.

If the PRD conflicts with an existing implementation, follow the PRD unless a newer project decision explicitly overrides it.

---

## 3. Product Scope

The MVP includes:

### Authentication

- Sign up.
- Login.
- Logout.
- Password recovery.
- Role-based access.

### Tenant

- Home.
- Search.
- Filters.
- Sorting.
- Property details.
- Favourites.
- Viewing requests.
- Notifications.
- Profile.

### Landlord/Agent

- Dashboard.
- Create property.
- Upload property images.
- Edit property.
- Manage property availability.
- View viewing requests.
- Accept/reject viewing requests.
- Notifications.
- Profile.

### Backend

- Authentication API.
- User API.
- Property API.
- Search/filter API.
- Favourite API.
- Viewing request API.
- Notification API.
- Authorization.

### Database

- Users.
- Properties.
- Property images.
- Amenities.
- Favourites.
- Viewing requests.
- Notifications.

Features outside the MVP should not be implemented unless explicitly requested.

---

## 4. Technology Stack

Use the following stack unless a documented project decision changes it.

### Mobile

- React Native.
- Expo.
- TypeScript.

### Backend

- Node.js.
- Express.
- TypeScript.
- REST API.

### Database

- PostgreSQL.
- Prisma ORM.

### Validation

- Zod.

### Authentication

- Secure access and refresh token authentication.

### Storage

- Cloudinary or an S3-compatible object/image storage service.

### Maps

- Google Maps or another approved map provider.

### Payments

Flutterwave may be added in a later phase. Do not implement payments in the MVP unless explicitly requested.

---

## 5. Repository Structure

Keep the project organized around clear application boundaries.

Expected structure:

```text
house-rental/
├── PRD.md
├── AGENTS.md
├── README.md
├── .env.example
├── .gitignore
│
├── .agents/
│   ├── rules/
│   │   ├── coding-standard.md
│   │   ├── database-schema.md
│   │   ├── security.md
│   │   ├── api-standard.md
│   │   ├── mobile-standard.md
│   │   └── git-conventions.md
│   │
│   └── skills/
│
├── mobile/
│   └── ...
│
└── backend/
    └── ...
```

Do not mix backend and mobile source code.

Shared business concepts should be represented consistently across both applications.

---

## 6. Build Strategy

Build the project in small, verifiable feature slices.

Use this order unless a documented dependency requires another order:

1. Project foundation.
2. Database setup.
3. Authentication.
4. User roles and authorization.
5. Property management.
6. Property search and filtering.
7. Property details.
8. Favourites.
9. Viewing requests.
10. Notifications.
11. Testing and security.
12. Production preparation.

Do not implement the entire application in one uncontrolled pass.

After completing each meaningful slice:

1. Run relevant tests.
2. Run type checks.
3. Run linting.
4. Fix failures.
5. Review the implementation against the PRD.
6. Update documentation if required.
7. Report what was completed.

---

## 7. Working Rules

### Before coding

Always:

- Read the relevant PRD requirements.
- Inspect related existing code.
- Identify dependencies.
- Identify affected database models.
- Identify affected API endpoints.
- Identify affected mobile screens.
- Check applicable rules.

Do not rewrite unrelated working code.

### During coding

- Prefer small changes.
- Reuse existing utilities and components.
- Avoid unnecessary dependencies.
- Keep functions focused.
- Keep components reasonably small.
- Use clear naming.
- Handle errors explicitly.
- Validate external input.
- Keep business logic out of presentation code where practical.

### After coding

Run:

- Type checking.
- Linting.
- Relevant tests.
- Build checks when appropriate.

Do not declare a feature complete when known tests or type checks are failing.

---

## 8. TypeScript Rules

Use strict TypeScript.

Avoid:

```ts
any
```

unless there is a documented and justified reason.

Prefer:

- Explicit types at API boundaries.
- Type-safe database access.
- Zod schemas for runtime validation.
- Reusable types where appropriate.
- Narrow types instead of broad objects.

Do not use type assertions to hide actual type errors.

Avoid unnecessary `as` casting.

---

## 9. API Rules

The backend must expose a clear REST API.

Use predictable HTTP methods:

- `GET` for retrieval.
- `POST` for creation.
- `PATCH` for partial updates.
- `DELETE` for deletion.

Use appropriate HTTP status codes.

Examples:

- `200` successful retrieval/update.
- `201` successful creation.
- `400` invalid request.
- `401` unauthenticated.
- `403` unauthorized.
- `404` resource not found.
- `409` conflict.
- `422` validation error when appropriate.
- `500` unexpected server error.

API responses should have consistent structures.

Never expose:

- Password hashes.
- Authentication secrets.
- Internal stack traces.
- Database credentials.
- Sensitive infrastructure details.

---

## 10. Validation

Validate all untrusted input.

Validation must happen on the server even when the mobile application already validates the input.

Validate:

- Email.
- Password.
- Phone number.
- Property title.
- Property description.
- Price.
- Property type.
- Bedrooms.
- Bathrooms.
- Location.
- Viewing dates.
- Viewing times.
- IDs.
- Query parameters.

Use Zod for API boundary validation.

Do not trust values supplied by the mobile application.

---

## 11. Authentication

Authentication must be implemented securely.

Requirements:

- Passwords must be hashed.
- Passwords must never be stored in plain text.
- Authentication tokens must be handled securely.
- Protected routes must require authentication.
- Logout must invalidate the appropriate authentication state.
- Password reset tokens must be time-limited.
- Authentication secrets must come from environment variables.
- Authentication credentials must never be committed to Git.

Do not place sensitive authentication data in URLs.

---

## 12. Authorization

Authentication and authorization are different.

Authentication answers:

> Who is this user?

Authorization answers:

> Is this user allowed to perform this action?

Authorization must be enforced on the backend.

### Tenant

A tenant can:

- Manage their own profile.
- Manage their own favourites.
- Create and manage their own viewing requests.

A tenant cannot:

- Edit another user's property.
- Delete another user's property.
- Manage another user's viewing requests.
- Perform landlord/agent-only actions.

### Landlord

A landlord can:

- Create properties.
- Manage properties they own.
- Manage viewing requests for their properties.

A landlord cannot manage another landlord's property unless the data model explicitly grants that permission.

### Agent

An agent can manage properties they are authorized to manage.

### Admin

Admin-only operations must require explicit admin authorization.

Never rely only on the mobile UI to hide restricted actions.

---

## 13. Database Rules

Use PostgreSQL with Prisma.

Database changes must be deliberate.

Before changing the schema:

1. Check the existing schema.
2. Check affected application code.
3. Check related relationships.
4. Check migrations.
5. Consider existing data.

Use proper foreign keys and indexes.

Add uniqueness constraints where the business rule requires uniqueness.

Examples:

- A user should not favourite the same property more than once.
- Unique user email.
- Appropriate unique identifiers.

Avoid storing duplicated data unless there is a clear reason.

Do not use destructive migrations casually.

Never delete production data to solve a development problem without explicit authorization.

---

## 14. Property Ownership

Property ownership is a security boundary.

Every property must have a clear owner or authorized agent relationship.

For property mutations:

1. Authenticate the user.
2. Load the property.
3. Verify ownership or authorization.
4. Perform the mutation.

Do not rely on a client-supplied owner ID.

The authenticated user's identity must come from the server-side authentication context.

---

## 15. Viewing Request Rules

Viewing requests must be tied to:

- A valid property.
- A valid tenant.
- A valid requested date/time.

Expected statuses:

- `PENDING`
- `ACCEPTED`
- `REJECTED`
- `CANCELLED`
- `COMPLETED`

Business rules must prevent invalid state changes.

Examples:

- A tenant cannot create a viewing request for a property that does not exist.
- A tenant cannot create requests for an unavailable property.
- A tenant cannot modify another tenant's request.
- A landlord/agent cannot manage requests belonging to another property owner.
- Cancelled or rejected requests should not be treated as active bookings.

---

## 16. Property Availability

Public search should only expose properties that are appropriate for public discovery.

Do not allow users to request viewings for:

- Rented properties.
- Archived properties.
- Rejected properties.
- Unavailable properties.

The backend must enforce this rule.

---

## 17. Image Uploads

Property images must be handled securely.

Requirements:

- Validate file type.
- Validate file size.
- Restrict supported image formats.
- Use trusted storage.
- Do not store arbitrary files directly on the application server when cloud storage is configured.
- Prevent executable file uploads.
- Associate uploaded images with the correct property.
- Verify property ownership before adding/removing images.

Never trust the file extension alone.

---

## 18. Mobile Development Rules

The mobile app should be:

- Simple.
- Responsive.
- Accessible.
- Easy to navigate.
- Consistent.

Use reusable components for repeated UI patterns.

Do not duplicate the same UI logic across many screens.

Screens should handle:

- Loading.
- Success.
- Empty states.
- Errors.
- Offline/network failures where appropriate.

Do not make the UI appear successful before the backend confirms an operation unless optimistic updates are intentionally designed and safely reversible.

---

## 19. Navigation

Use role-aware navigation.

Tenants should see tenant features.

Landlords and agents should see property-management features.

Admin functionality should not be exposed through ordinary user navigation unless explicitly required.

Navigation guards must not replace backend authorization.

---

## 20. State Management

Use the simplest state-management approach that satisfies the feature.

Do not introduce a large state-management library without a clear need.

Separate:

- Server state.
- Authentication state.
- Local UI state.
- Form state.

Avoid unnecessary global state.

---

## 21. Error Handling

Errors must be handled deliberately.

The backend should:

- Return appropriate status codes.
- Return safe error messages.
- Log useful server-side information.
- Avoid leaking sensitive implementation details.

The mobile app should:

- Show clear user-friendly messages.
- Avoid displaying raw server errors.
- Handle network failures.
- Provide retry actions where appropriate.

Do not silently ignore errors.

---

## 22. Environment Variables

Secrets and environment-specific configuration must be stored in environment variables.

Examples:

```text
DATABASE_URL
JWT_SECRET
JWT_REFRESH_SECRET
CLOUDINARY_URL
GOOGLE_MAPS_API_KEY
```

Use `.env.example` to document required variables without exposing real credentials.

Never commit:

```text
.env
```

or real secrets to Git.

---

## 23. Testing

Test business-critical behaviour.

At minimum, test:

### Authentication

- Registration.
- Login.
- Invalid credentials.
- Protected routes.

### Authorization

- Tenant restrictions.
- Landlord ownership.
- Agent ownership/authorization.
- Admin-only actions.

### Properties

- Property creation.
- Property update.
- Property deletion/archive.
- Property visibility.

### Favourites

- Add favourite.
- Remove favourite.
- Duplicate favourite prevention.
- User isolation.

### Viewing Requests

- Create request.
- Invalid property.
- Unavailable property.
- Accept request.
- Reject request.
- Cancel request.
- User isolation.

Tests should verify both successful and rejected operations.

---

## 24. Code Quality

Prefer readable code over clever code.

Use:

- Meaningful names.
- Small focused functions.
- Clear module boundaries.
- Reusable utilities.
- Consistent formatting.

Avoid:

- Huge components.
- Huge controller functions.
- Deeply nested conditional logic.
- Copy-pasted business logic.
- Unused code.
- Unused dependencies.
- Temporary debug code.
- Hardcoded secrets.

Comments should explain why something exists when the reason is not obvious.

Do not add comments that simply restate the code.

---

## 25. Dependencies

Before adding a dependency:

1. Check whether the project already has a solution.
2. Check whether the dependency is necessary.
3. Prefer established packages.
4. Avoid adding packages for trivial functionality.
5. Check compatibility with the existing stack.

Do not add dependencies without a reason.

---

## 26. Git Rules

Use small, meaningful commits.

Commit messages should describe the change.

Examples:

```text
feat(auth): add user registration
feat(property): add property creation
feat(search): add property filters
fix(auth): prevent invalid refresh token reuse
test(property): add ownership authorization tests
docs: update API setup instructions
```

Do not commit:

- Secrets.
- Build artifacts.
- Temporary files.
- Debug logs.
- Local database files.

Do not rewrite shared Git history unless explicitly requested.

---

## 27. Documentation

Update documentation when changes affect:

- Setup.
- Architecture.
- Database.
- API.
- Authentication.
- Environment variables.
- Build commands.
- Deployment.

README should explain how a new developer can:

1. Install dependencies.
2. Configure environment variables.
3. Start PostgreSQL.
4. Run database migrations.
5. Start the backend.
6. Start the mobile app.
7. Run tests.

---

## 28. Antigravity Workflow

When working in Antigravity:

### Step 1 — Understand

Read:

```text
PRD.md
AGENTS.md
.agents/rules/*
```

as applicable.

### Step 2 — Inspect

Inspect the existing implementation before modifying it.

### Step 3 — Plan

State:

- Current phase.
- Feature being implemented.
- Files likely to change.
- Database changes.
- API changes.
- Mobile changes.
- Tests required.

### Step 4 — Implement

Implement only the agreed feature slice.

### Step 5 — Verify

Run:

- Tests.
- Type checking.
- Linting.
- Build checks when relevant.

### Step 6 — Review

Check:

- PRD compliance.
- Authorization.
- Validation.
- Error handling.
- Data isolation.
- Mobile UX.

### Step 7 — Report

Report:

- What was implemented.
- What was tested.
- Any remaining issues.
- Any decisions that need approval.

Do not claim success when verification has not been performed.

---

## 29. Handling Ambiguity

If a requirement is unclear:

1. Check the PRD.
2. Check existing rules.
3. Check existing implementation.
4. Choose the simplest safe interpretation if implementation can proceed.
5. Clearly document assumptions.
6. Ask for a decision when the ambiguity affects architecture, security, money, data ownership, or user-facing behaviour.

Do not silently make major product decisions.

---

## 30. Scope Control

Do not add unrelated features during implementation.

For example, while implementing property search, do not automatically add:

- Reviews.
- Chat.
- Payments.
- AI recommendations.
- Rental agreements.

If a useful feature is discovered, record it as a proposed future improvement rather than silently implementing it.

---

## 31. Security Priority

Security requirements take priority over convenience.

If a feature can expose:

- User data.
- Property ownership.
- Private contact information.
- Authentication credentials.
- Viewing request information.

then authorization and validation must be implemented before considering the feature complete.

Never weaken security to make a test or UI flow pass.

---

## 32. Definition of Complete

A feature is complete only when:

- Its requirements are implemented.
- Its API behaviour is correct.
- Authorization is enforced.
- Input is validated.
- Errors are handled.
- Relevant tests pass.
- Type checking passes.
- Linting passes.
- The mobile UI handles loading, success, empty, and error states where applicable.
- Documentation is updated when necessary.

A feature is not complete simply because the screen exists.

---

## 33. Current Build Phase

At project initialization:

```text
Phase: 1 — Foundation
Status: NOT STARTED
```

The first implementation task should establish the project foundation without prematurely implementing the complete application.

After each phase, update the project status in the relevant documentation.

---

## 34. Final Instruction to Antigravity

Build House Rental as a production-minded application, not as a disposable demo.

Follow the PRD and project rules.

Prioritize:

1. Correctness.
2. Security.
3. Data isolation.
4. Maintainability.
5. Simple user experience.
6. Testability.
7. Performance.

Do not skip architecture, validation, authorization, or testing merely to move faster.

When requirements change, update the relevant documentation before making large implementation changes.
