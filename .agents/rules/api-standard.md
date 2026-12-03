# REST API Standards — House Rental

This document defines the architectural standards, conventions, and contracts for the **House Rental** REST API. Consistency across endpoints simplifies mobile integration and ensures high reliability.

---

## 1. URL Conventions & Routing

### 1.1 API Prefix & Versioning
- All API routes must be prefixed with the version identifier:
  ```text
  /api/v1
  ```
- Major breaking changes must introduce a new version route (e.g., `/api/v2`).

### 1.2 Resource Naming
- Use plural nouns in `kebab-case` for resource paths:
  - `/api/v1/properties`
  - `/api/v1/viewing-requests`
  - `/api/v1/favourites`
  - `/api/v1/notifications`
  - `/api/v1/users`
  - `/api/v1/payments` (billing, checkout initialization, verification, webhooks, and history)
- Nested resources should represent natural ownership hierarchies:
  - `/api/v1/properties/:id/images` (images belonging to a property)
  - `/api/v1/properties/:id/status` (status change of a property)
- Avoid verbs in resource paths. Use HTTP methods to convey actions:
  - **Good:** `POST /api/v1/properties`
  - **Bad:** `POST /api/v1/createProperty`
  - **Good:** `DELETE /api/v1/favourites/:propertyId`
  - **Bad:** `POST /api/v1/removeFavourite`

---

## 2. HTTP Methods & Semantics

| Method | Idempotent | Safe | Typical Use |
| :--- | :--- | :--- | :--- |
| `GET` | Yes | Yes | Retrieve resource(s). Must never alter server state. |
| `POST` | No | No | Create a new resource, submit forms, or trigger operations (e.g. login). |
| `PATCH` | Yes / No | No | Apply partial modifications to a resource. |
| `PUT` | Yes | No | Replace an entire resource or idempotent upload. |
| `DELETE` | Yes | No | Delete or soft-delete a resource. |

---

## 3. HTTP Status Codes

Endpoints must return accurate HTTP status codes:

| Code | Meaning | Use Case |
| :--- | :--- | :--- |
| **200 OK** | Success | Standard response for successful `GET`, `PATCH`, or `PUT`. |
| **201 Created** | Created | Successful `POST` creating a resource. Includes `data`. |
| **204 No Content**| No Content | Successful `DELETE` or action returning no body. |
| **400 Bad Request**| Client Error | Malformed JSON or generic request failure. |
| **401 Unauthorized**| Unauthenticated | Missing, invalid, or expired JWT token. |
| **403 Forbidden** | Unauthorized | Authenticated user lacks permission or does not own the resource. |
| **404 Not Found** | Not Found | Target resource ID does not exist. |
| **409 Conflict** | Conflict | Duplicate entry (e.g., email already registered, property already favourited). |
| **422 Unprocessable**| Validation Error| Zod request schema validation failure with field-level details. |
| **429 Too Many** | Rate Limited | Exceeded rate limit threshold. |
| **500 Server Error**| Internal Error | Unhandled server error (sanitized before returning). |

---

## 4. Standard Response Envelope

All API responses must follow a predictable JSON envelope.

### 4.1 Success Response (Single Item)
```json
{
  "success": true,
  "data": {
    "id": "c1a2b3d4-...",
    "title": "Modern 3 Bedroom Apartment in Lekki Phase 1",
    "price": 3500000,
    "rentalPeriod": "YEARLY",
    "propertyType": "APARTMENT",
    "status": "PUBLISHED",
    "createdAt": "2026-11-20T10:00:00.000Z"
  }
}
```

### 4.2 Success Response (Paginated Collection)
```json
{
  "success": true,
  "data": [
    { "id": "...", "title": "..." },
    { "id": "...", "title": "..." }
  ],
  "meta": {
    "page": 1,
    "limit": 20,
    "total": 45,
    "totalPages": 3,
    "hasNextPage": true,
    "hasPrevPage": false
  }
}
```

### 4.3 Error Response
```json
{
  "success": false,
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Invalid request parameters",
    "details": [
      {
        "field": "price",
        "message": "Price must be a positive number"
      },
      {
        "field": "bedrooms",
        "message": "Bedrooms must be an integer between 0 and 50"
      }
    ]
  }
}
```

---

## 5. Request Validation with Zod

Validation must occur before execution reaches the controller or service layer.

### 5.1 Validation Middleware
A generic `validateRequest` middleware validates `body`, `query`, and `params`:
```ts
export const validateRequest = (schemas: {
  body?: ZodSchema;
  query?: ZodSchema;
  params?: ZodSchema;
}) => {
  return (req: Request, res: Response, next: NextFunction) => {
    try {
      if (schemas.body) req.body = schemas.body.parse(req.body);
      if (schemas.query) req.query = schemas.query.parse(req.query);
      if (schemas.params) req.params = schemas.params.parse(req.params);
      next();
    } catch (error) {
      if (error instanceof ZodError) {
        return res.status(422).json({
          success: false,
          error: {
            code: 'VALIDATION_ERROR',
            message: 'Validation failed',
            details: error.errors.map(err => ({
              field: err.path.join('.'),
              message: err.message
            }))
          }
        });
      }
      next(error);
    }
  };
};
```

---

## 6. Pagination, Filtering & Sorting Standards

### 6.1 Pagination Defaults
- `page`: Default `1`, minimum `1`.
- `limit`: Default `20`, maximum `50`.
- Handled defensively in query validation:
  ```ts
  export const paginationQuerySchema = z.object({
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(50).default(20)
  });
  ```

### 6.2 Filtering Query Parameters
Filtering parameters must be explicit and typed:
- `city`: String (case-insensitive substring or match)
- `area`: String
- `propertyType`: `PropertyType` enum
- `minPrice`: Coerced number (`>= 0`)
- `maxPrice`: Coerced number (`>= minPrice`)
- `bedrooms`: Coerced integer (`>= 0`)
- `bathrooms`: Coerced integer (`>= 0`)
- `amenities`: Comma-separated amenity IDs (e.g., `?amenities=id1,id2`)

### 6.3 Sorting Standards
- `sortBy`: Allowed fields: `createdAt`, `price`, `bedrooms`. Default: `createdAt`.
- `sortOrder`: `asc` or `desc`. Default: `desc`.

---

## 7. Authentication Header & Request Context

- Authenticated requests must include the token in the standard header:
  ```text
  Authorization: Bearer <access_token>
  ```
- The authentication middleware attaches verified claims to `req.user`:
  ```ts
  interface RequestUser {
    id: string;
    email: string;
    role: UserRole;
  }
  ```
- Every service operation requiring user identity receives `req.user.id` passed explicitly from the controller. Controllers must never read identity from client request bodies.

---

## 8. Observability & Request Tracing

- Every incoming HTTP request must be tagged with a unique request ID via the `X-Request-ID` header (generating a UUID if none is provided by the client).
- Include `requestId` in log entries and error response envelopes to facilitate debugging.
- Log HTTP method, URL path, response status, and latency for every completed request.
