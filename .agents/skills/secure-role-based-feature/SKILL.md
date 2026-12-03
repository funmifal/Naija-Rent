---
name: secure-role-based-feature
description: Systematic workflow for implementing and verifying role-based access control (RBAC), multi-tenant data isolation, and IDOR prevention across backend endpoints.
---

# Secure Role-Based Feature Workflow

## 1. When the Skill Should Be Used

Use this skill whenever you need to:
- Implement or update an endpoint restricted to specific user roles (e.g., Landlord/Agent property creation, Admin moderation).
- Enforce user data isolation (ensuring tenants only view their own viewing requests, notifications, or favourites).
- Protect resources against Insecure Direct Object References (IDOR) during update, delete, or status-change operations.
- Audit an existing feature for authorization vulnerabilities or privilege escalation flaws.

---

## 2. What Information Must Be Checked First

Before securing the feature:
1. **User Roles in PRD:** Review `PRD.md` Section 4 ("Target Users") and Section 16 ("Security and Authorization Rules") to confirm the exact role permissions:
   - `TENANT`: Search properties, save favourites, create/cancel viewing requests, manage personal profile.
   - `LANDLORD`: Create/edit own properties, manage availability, view/accept/reject viewing requests for own properties.
   - `AGENT`: Same property management and viewing request permissions as landlord.
   - `ADMIN`: User suspension, listing moderation, report management.
2. **Security Rules:** Read `.agents/rules/security.md` completely.
3. **Target Endpoints & Handlers:** Inspect the affected controller and service methods.

---

## 3. Preconditions

- Authentication middleware (`authenticateToken`) is functioning and sets `req.user = { id, email, role }`.
- Role-guard middleware (`requireRole`) is available.
- Prisma models have explicit ownership foreign keys (e.g. `Property.ownerId`, `ViewingRequest.tenantId`, `Favourite.userId`).

---

## 4. Step-by-Step Workflow

### Step 1: Establish the Permission Matrix
Document the permissions required for every endpoint in the slice:
```text
Endpoint                     | Allowed Roles             | Ownership Rule
-----------------------------|---------------------------|----------------------------------
POST /api/v1/properties      | LANDLORD, AGENT, ADMIN    | Created with ownerId = req.user.id
PATCH /api/v1/properties/:id | LANDLORD, AGENT, ADMIN    | Must own property (ownerId == req.user.id)
DELETE /api/v1/properties/:id| LANDLORD, AGENT, ADMIN    | Must own property (ownerId == req.user.id)
POST /api/v1/viewing-requests| TENANT, ADMIN             | Created with tenantId = req.user.id
PATCH /api/v1/viewing-requests/:id/status | LANDLORD, AGENT, TENANT | Landlord if accepting/rejecting; Tenant if cancelling
```

### Step 2: Apply Route-Level Authentication & Role Guards
In the module router file (`<resource>.routes.ts`), attach middleware in the correct sequence:
```ts
router.post(
  '/',
  authenticateToken,
  requireRole(UserRole.LANDLORD, UserRole.AGENT, UserRole.ADMIN),
  validateRequest({ body: createPropertySchema }),
  propertyController.create
);
```

### Step 3: Implement Resource Ownership Checks in the Service Layer
Never rely on route middleware alone when an operation targets an existing resource by ID.
Enforce ownership in `<resource>.service.ts`:
```ts
export async function updateProperty(
  propertyId: string,
  userId: string,
  userRole: UserRole,
  input: UpdatePropertyInput
): Promise<Property> {
  const property = await prisma.property.findUnique({
    where: { id: propertyId },
    select: { id: true, ownerId: true }
  });

  if (!property) {
    throw new NotFoundError('Property', propertyId);
  }

  // Admin bypass; otherwise user must be the resource owner
  if (userRole !== UserRole.ADMIN && property.ownerId !== userId) {
    throw new ForbiddenError('You do not have permission to modify this property');
  }

  return prisma.property.update({
    where: { id: propertyId },
    data: input
  });
}
```

### Step 4: Prevent IDOR in Direct Lookups & Deletions
For tenant-scoped resources (e.g., Favourites, Viewing Requests), scope queries directly by `userId` to eliminate IDOR risks:
```ts
// Good: Scoped by tenant
export async function getTenantViewingRequest(requestId: string, tenantId: string) {
  const request = await prisma.viewingRequest.findFirst({
    where: {
      id: requestId,
      tenantId: tenantId
    },
    include: { property: true }
  });

  if (!request) {
    throw new NotFoundError('ViewingRequest', requestId);
  }
  return request;
}
```

### Step 5: Prevent Privilege Escalation in User Updates
- In registration or profile update services, prohibit modifications to `role` or `isSuspended` unless executed by an admin session.
- Strip `role` from public signup schemas or reject if `role === 'ADMIN'`.

### Step 6: Write Automated Security Tests
Create automated security test cases in `backend/tests/security/` or the module integration test:
1. **Unauthenticated Test:** Request without Bearer token -> Expect `401 Unauthorized`.
2. **Wrong Role Test:** Tenant attempting to call Landlord endpoint -> Expect `403 Forbidden`.
3. **IDOR Test (Different Owner):** Landlord A attempting to update or delete Landlord B's property -> Expect `403 Forbidden`.
4. **Tenant Isolation Test:** Tenant A attempting to access Tenant B's viewing request -> Expect `404 Not Found` or `403 Forbidden`.
5. **Admin Access Test:** Admin user attempting to manage any resource -> Expect `200 OK`.

---

## 5. Files or Systems Likely to Be Affected

- `backend/src/middlewares/auth.middleware.ts`
- `backend/src/middlewares/role.middleware.ts`
- `backend/src/modules/<resource>/*.routes.ts`
- `backend/src/modules/<resource>/*.service.ts`
- `backend/tests/security/*.test.ts`

---

## 6. Validation Requirements

- Every mutating endpoint strictly verifies ownership before executing database mutations.
- Authenticated user context (`req.user.id`) is the sole source of identity truth.
- Security tests confirm that unauthorized attempts fail with appropriate `401` or `403` status codes.
- Responses do not leak whether a resource exists if unauthorized (where appropriate).

---

## 7. Testing Requirements

- **Role matrix coverage:** Verify every role against every endpoint in the slice.
- **Negative testing:** Verify that modifying URL parameters or request body IDs cannot trick the system into modifying another user's records.
- **Tamper testing:** Verify that submitting `role: "ADMIN"` in public registration fails validation.

---

## 8. Completion Criteria

- [ ] Route middleware restricts unauthenticated and unauthorized roles.
- [ ] Service layer verifies ownership against `req.user.id`.
- [ ] No client-supplied ID overrides the authenticated session.
- [ ] All security and authorization tests pass.

---

## 9. Common Mistakes to Avoid

- **UI-Only Security:** Hiding an "Edit" or "Delete" button in React Native while leaving the Express endpoint accessible without ownership checks.
- **Missing Ownership Check on DELETE:** Deleting by ID (`prisma.property.delete({ where: { id } })`) without verifying `ownerId`.
- **Relying on Client Identity:** Reading `req.body.ownerId` or `req.headers['x-user-id']` instead of the cryptographically verified JWT payload.
- **Leaking Resource Existence:** Returning `403` when a tenant tries to inspect an unrelated viewing request, confirming its existence, when `404` prevents enumeration.
