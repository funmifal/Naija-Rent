# Mobile Application Standards — House Rental

This document defines the React Native, Expo, and TypeScript standards for the **House Rental** mobile application. The mobile app must provide a clean, responsive, accessible, and resilient user experience.

---

## 1. Tech Stack & Environment

- **Framework:** React Native with Expo (Managed Workflow).
- **Language:** TypeScript with strict mode enabled.
- **Navigation:** Expo Router (File-based navigation under `mobile/app/`).
- **Form Handling:** React Hook Form with Zod validation resolver.
- **Secure Storage:** `expo-secure-store`.
- **Image Handling:** `expo-image` (high-performance caching).
- **Typography:** Plus Jakarta Sans with native platform fallbacks.

---

## 2. Directory Structure

```text
mobile/
├── assets/                  # App icons, splash screens, static images
├── src/
│   ├── components/
│   │   ├── ui/              # Reusable primitives (Button, Input, Card, Badge, Modal, EmptyState)
│   │   └── property/        # Property-specific components (PropertyCard, ImageCarousel, AmenityTag)
│   ├── context/             # React Context providers (AuthContext, ThemeContext)
│   ├── hooks/               # Custom hooks (useProperties, useViewingRequests, useDebounce)
│   ├── navigation/          # Navigators, stacks, and navigation types
│   │   ├── AuthNavigator.tsx
│   │   ├── TenantTabNavigator.tsx
│   │   ├── LandlordTabNavigator.tsx
│   │   └── RootNavigator.tsx
│   ├── screens/
│   │   ├── auth/            # Welcome, Login, SignUp, ForgotPassword, ResetPassword
│   │   ├── tenant/          # Home, Search, SearchResults, PropertyDetails, Saved, Requests, Profile
│   │   └── landlord/        # Dashboard, MyProperties, AddProperty, EditProperty, Requests, Profile
│   ├── services/
│   │   ├── api/             # API client, interceptors, and resource endpoints
│   │   └── storage/         # SecureStore token wrappers
│   ├── theme/               # Design tokens (colors, typography, spacing, shadows)
│   ├── types/               # TypeScript interfaces, DTOs, and navigation params
│   └── utils/               # Formatters (currency, dates), validators, error handlers
├── App.tsx                  # Root entry point with providers
└── app.json                 # Expo configuration
```

---

## 3. Navigation & Role-Aware Flow

### 3.1 Typed Navigation
All navigators and screens must define explicit param lists:
```ts
export type RootStackParamList = {
  Auth: undefined;
  TenantMain: undefined;
  LandlordMain: undefined;
  PropertyDetails: { propertyId: string };
  RequestViewing: { propertyId: string; propertyTitle: string };
};

export type TenantTabParamList = {
  Home: undefined;
  Search: undefined;
  Saved: undefined;
  Requests: undefined;
  Profile: undefined;
};

export type LandlordTabParamList = {
  Dashboard: undefined;
  MyProperties: undefined;
  AddProperty: undefined;
  Requests: undefined;
  Profile: undefined;
};
```

### 3.2 Dynamic Role Switching
- Navigation state switches conditionally based on `isAuthenticated` and `user.role` from `AuthContext`:
  - **Unauthenticated:** Renders `AuthNavigator`.
  - **Tenant:** Renders `TenantTabNavigator` + shared modal screens.
  - **Landlord / Agent:** Renders `LandlordTabNavigator` + property management screens.
- When an authentication token expires or is invalidated, `AuthContext` resets state, automatically redirecting to `AuthNavigator`.

---

## 4. Mandatory UI States

Every data-driven screen must handle and render four explicit states:

### 4.1 Loading State
- Render skeleton placeholders or an `ActivityIndicator` centered on the screen.
- Disable submit buttons and show activity spinners during form submissions to prevent duplicate submissions.

### 4.2 Empty State
- When an array or list returns 0 items, render the standardized `EmptyState` component.
- The component must display an icon, a descriptive title, a helpful explanation, and an optional call-to-action button:
  - **No Saved Properties:** *"You have not saved any properties yet. Tap the heart icon on any listing to save it here."* -> Button: *"Explore Properties"*.
  - **No Viewing Requests:** *"You do not have any viewing requests yet."*
  - **No Search Results:** *"We could not find properties matching your search criteria. Try adjusting your filters."* -> Button: *"Reset Filters"*.
  - **No Listed Properties:** *"You have not listed any properties yet."* -> Button: *"Add Property"*.

### 4.3 Error State
- Never show raw technical errors, stack traces, or uncaught promise errors to the user.
- Provide a user-friendly message with a "Retry" button for recoverable errors (e.g. network timeout).
- Display inline field error messages under form inputs for validation errors.

### 4.4 Success State
- The populated content view with pull-to-refresh (`RefreshControl`) enabled for lists and dashboards.

---

## 5. API Client & Authentication Handling

### 5.1 Centralized HTTP Client
- Axios or Fetch wrapped in an `apiClient` singleton.
- Automatically attaches Bearer token from `expo-secure-store` on every outgoing request:
  ```ts
  apiClient.interceptors.request.use(async (config) => {
    const token = await getAccessToken();
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  });
  ```

### 5.2 Token Refresh Interceptor
- Response interceptor listens for `401 Unauthorized`.
- Automatically calls `/api/v1/auth/refresh` using the stored refresh token.
- If refresh succeeds: updates stored tokens and retries the original failed request.
- If refresh fails: calls `logout()` on `AuthContext`, clearing tokens and returning to Login.

### 5.3 Secure Storage
- Tokens must be stored **only** in `expo-secure-store`:
  ```ts
  await SecureStore.setItemAsync('access_token', token);
  await SecureStore.setItemAsync('refresh_token', refreshToken);
  ```
- Plain `AsyncStorage` is prohibited for auth credentials.

---

## 6. Form Management & Validation

- All input forms (Login, Sign Up, Add Property, Request Viewing) must use `react-hook-form` with `@hookform/resolvers/zod`.
- Mobile form validation schemas must mirror backend validation rules to give instant user feedback:
  ```tsx
  const { control, handleSubmit, formState: { errors, isSubmitting } } = useForm<AddPropertyFormData>({
    resolver: zodResolver(addPropertySchema),
  });
  ```
- Wrap input screens with `KeyboardAvoidingView` (with `behavior={Platform.OS === 'ios' ? 'padding' : undefined}`) and `ScrollView` with `keyboardShouldPersistTaps="handled"`.

---

## 7. Responsive Layouts & Styling

- **Design System First:** Use theme constants (`colors`, `spacing`, `typography`, `borderRadius`) from `src/theme/`.
- **No Hardcoded Dimensions:** Avoid fixed pixel widths and heights for content containers. Use Flexbox layout, percentage sizing, and `useWindowDimensions`.
- **Safe Area Insets:** Always wrap top-level screens in `SafeAreaView` from `react-native-safe-area-context` to handle notches, status bars, and home indicators.
- **Touch Target Sizes:** All interactive touch targets (buttons, icons, list items) must have a minimum dimensions of **44x44 dp** for accessibility.

---

## 8. Image Handling & Performance

- **Component:** Use `Image` from `expo-image` instead of React Native's default `Image` for built-in disk/memory caching and blurhash placeholders.
- **Aspect Ratios:** Maintain clear aspect ratios (e.g., 16:9 or 4:3) on property image carousels and cards.
- **Fallback Placeholders:** Display a subtle placeholder icon if an image fails to load or the URL is invalid.
- **Upload Optimization:** Before uploading user-selected images, compress photos using `expo-image-manipulator` to prevent multi-megabyte payloads over mobile data connections.

---

## 9. Accessibility (a11y)

- All interactive components (touchable buttons, custom icons) must declare:
  - `accessible={true}`
  - `accessibilityRole="button"` (or `"link"`, `"header"`, etc.)
  - `accessibilityLabel="Descriptive purpose of button"`
- Text contrast must adhere to WCAG AA standards (minimum contrast ratio of 4.5:1 against backgrounds).
- Do not rely on color alone to convey status (combine color indicators with clear textual badges).
