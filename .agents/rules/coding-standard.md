# Coding Standard — House Rental

This document defines the engineering and coding standards for the **House Rental** mobile and backend applications. Every agent and contributor must adhere to these standards during implementation.

---

## 1. TypeScript Strictness & Type Safety

The project utilizes TypeScript across both the backend (Node.js/Express) and mobile (React Native/Expo) codebases.

### 1.1 Strict Mode
- `strict: true` must remain enabled in all `tsconfig.json` files.
- Never disable strict compiler checks (such as `noImplicitAny`, `strictNullChecks`, `noUnusedLocals`, or `noUnusedParameters`).

### 1.2 Ban on `any`
- The `any` type is prohibited.
- If a value has an unknown shape (e.g., untyped external API response, dynamic JSON), use `unknown` and narrow the type using type guards or runtime validation (e.g., Zod schema parsing).
- Any exceptional use of `any` requires an explicit, documented explanation and must be approved.

### 1.3 Safe Type Assertions
- Do not use type assertions (`as Type`) to bypass type errors or hide unhandled `null`/`undefined` states.
- The non-null assertion operator (`!`) is prohibited unless proven unreachable by compiler control flow and accompanied by a code comment.
- Prefer type predicates (`is`) and discriminated unions over type casting:
  ```ts
  // Good: Type guard
  function isViewingRequest(data: unknown): data is ViewingRequest {
    return typeof data === 'object' && data !== null && 'requestedDate' in data;
  }
  ```

### 1.4 Explicit Function & API Signatures
- All exported functions, service methods, API handlers, and custom hooks must explicitly define their parameter and return types:
  ```ts
  // Good
  export async function getPropertyById(id: string): Promise<PropertyDetailDto> { ... }

  // Bad: Implicit any return
  export async function getPropertyById(id: string) { ... }
  ```

---

## 2. Architecture & Code Structure

The repository maintains a strict boundary between the backend and mobile applications:
```text
house-rental/
├── backend/
│   ├── src/
│   │   ├── config/          # Environment variables & constants
│   │   ├── middlewares/     # Auth, error, rate-limit, validation middlewares
│   │   ├── modules/         # Domain modules (auth, property, viewing, favourite, etc.)
│   │   │   └── [module]/    # routes, controller, service, schema, types
│   │   ├── utils/           # Shared helpers, formatters, loggers
│   │   ├── app.ts           # Express app setup
│   │   └── server.ts        # Server entry point
│   └── tests/               # Unit, integration, and security tests
│
└── mobile/
    ├── src/
    │   ├── components/      # UI primitives & domain-specific components
    │   ├── context/         # Auth & global state providers
    │   ├── hooks/           # Custom React hooks
    │   ├── navigation/      # React Navigation navigators & stacks
    │   ├── screens/         # Screen components grouped by role
    │   ├── services/        # HTTP client & API endpoints
    │   ├── theme/           # Design system tokens (colors, typography, spacing)
    │   ├── types/           # Shared interfaces & navigation types
    │   └── utils/           # Client-side formatters & helpers
    └── App.tsx              # Application entry point
```

### 2.1 Single Responsibility Principle (SRP)
- **Controllers** only handle HTTP protocol concerns: extracting input from `req`, delegating to services, and invoking response formatting.
- **Services** encapsulate domain logic, business invariants, authorization checks, and orchestrate database interactions.
- **Repositories / Prisma Calls** encapsulate raw queries and database persistence.
- **Screens** handle layout, coordinate hooks, and render UI states.
- **UI Components** are purely presentational and receive data/handlers via props.

---

## 3. Naming Conventions

Consistency in naming improves readability and project navigation.

| Target | Convention | Example |
| :--- | :--- | :--- |
| **Files & Folders** | `kebab-case` | `property-card.tsx`, `viewing-request.service.ts` |
| **Classes, Interfaces, Types, Enums** | `PascalCase` | `PropertyService`, `ViewingRequestDto`, `UserRole` |
| **Functions & Methods** | `camelCase` | `getPropertyById`, `createViewingRequest` |
| **Variables & Parameters** | `camelCase` | `propertyId`, `accessToken` |
| **Global Constants & Enums Values** | `UPPER_SNAKE_CASE` | `DEFAULT_PAGE_SIZE`, `MAX_IMAGE_COUNT` |
| **React Components** | `PascalCase` | `PropertyCard`, `EmptyState` |
| **Custom Hooks** | `camelCase` prefixed with `use` | `useProperties`, `useAuth` |
| **Booleans** | Prefixed with `is`, `has`, `can`, `should` | `isAvailable`, `hasPermission`, `canEdit` |

---

## 4. Function Design

- **Focused Scope:** A function should perform a single task. Keep functions under 30 lines when practical.
- **Parameter Limit:** Functions should take a maximum of 3 positional parameters. If more parameters are required, use a typed object:
  ```ts
  // Good
  interface CreatePropertyParams {
    ownerId: string;
    title: string;
    price: number;
    propertyType: PropertyType;
    bedrooms: number;
    bathrooms: number;
    address: string;
  }
  export async function createProperty(params: CreatePropertyParams): Promise<Property> { ... }

  // Bad
  export async function createProperty(ownerId: string, title: string, price: number, type: string, beds: number, baths: number, address: string) { ... }
  ```
- **Guard Clauses & Early Returns:** Eliminate nested `if-else` pyramids by returning early:
  ```ts
  // Good
  if (!user) {
    throw new UnauthorizedError('User must be authenticated');
  }
  if (user.role !== UserRole.LANDLORD && user.role !== UserRole.AGENT) {
    throw new ForbiddenError('Only landlords and agents can list properties');
  }
  // Proceed with creation
  ```

---

## 5. React Native Component Standards

- **Functional Components:** Always write functional components with explicit TypeScript interfaces for props:
  ```tsx
  interface PropertyCardProps {
    property: PropertySummary;
    onPress: (id: string) => void;
    onFavouriteToggle?: (id: string) => void;
    isFavourited?: boolean;
  }

  export const PropertyCard: React.FC<PropertyCardProps> = ({
    property,
    onPress,
    onFavouriteToggle,
    isFavourited = false,
  }) => {
    // Render UI
  };
  ```
- **No Heavy Logic in JSX:** Compute derived values outside the JSX return block.
- **Extract Render Callbacks:** When using `FlatList`, extract `renderItem` and `keyExtractor` to dedicated functions to prevent inline closure recreations.

---

## 6. Error Handling

- **Custom Application Errors:** Use custom error classes inheriting from a base `AppError`:
  ```ts
  export class AppError extends Error {
    constructor(
      public readonly message: string,
      public readonly statusCode: number = 500,
      public readonly code: string = 'INTERNAL_SERVER_ERROR',
      public readonly details?: unknown
    ) {
      super(message);
      Object.setPrototypeOf(this, new.target.prototype);
    }
  }

  export class NotFoundError extends AppError {
    constructor(resource: string, id?: string) {
      super(id ? `${resource} with id '${id}' was not found` : `${resource} was not found`, 404, 'NOT_FOUND');
    }
  }

  export class ForbiddenError extends AppError {
    constructor(message: string = 'Access denied') {
      super(message, 403, 'FORBIDDEN');
    }
  }
  ```
- **Centralized Error Middleware:** Catch errors in a global Express middleware. Never let unhandled promise rejections crash the server or leak raw database error details.
- **Never Silently Swallow Errors:** Empty `catch {}` blocks are forbidden. Always log the error or re-throw an appropriate application error.

---

## 7. Reusability & DRY Principles

- **Extract Shared Utilities:** Currency formatting (Nigerian Naira `₦`), date formatting, and string manipulation must live in dedicated utility functions rather than being re-implemented across screens or controllers.
- **Design System Consistency:** Colors, spacing, font sizes, and border radii must be consumed from `theme.ts`. Hardcoded hex color codes or arbitrary pixel margins inside screen files are disallowed.
- **Contract Sharing:** Derive TypeScript types directly from Zod schemas using `z.infer<typeof schema>`. This guarantees that runtime validation rules and compile-time types never diverge.

---

## 8. Dependency Management

- **Strict Justification:** Do not install packages for trivial tasks that can be written in a few lines of clean TypeScript (e.g., simple date formatting or basic string operations).
- **Security & Quality:** Any proposed dependency must be actively maintained, have zero known high/critical CVEs, and support TypeScript natively.
- **Expo Compatibility:** Mobile dependencies must be fully compatible with the active Expo SDK version.

---

## 9. Code Formatting

- 2 spaces indentation.
- Semicolons required.
- Single quotes for strings (except in JSX where double quotes are standard).
- Trailing commas in multi-line objects and arrays (`es5` standard).
- Maximum line length of 100 characters.
- Automated formatting enforced via Prettier and linting via ESLint.

---

## 10. Code Review & Completion Expectations

Before marking any feature slice complete or opening a pull request:
1. `npm run typecheck` (`tsc --noEmit`) must complete with zero errors.
2. `npm run lint` must pass with zero warnings or errors.
3. Unit and integration tests for the changed modules must pass 100%.
4. No `console.log`, temporary debugging code, or commented-out blocks can remain.
5. Implementation must directly satisfy the requirements specified in `PRD.md`.
