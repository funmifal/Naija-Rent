---
name: create-mobile-api-feature
description: Repeatable workflow for building a mobile screen connected to a backend REST API with React Hook Form, typed API services, and the 4 mandatory UI states.
---

# Create Mobile API Feature Workflow

## 1. When the Skill Should Be Used

Use this skill whenever you need to build or connect a React Native / Expo mobile screen to a backend REST API resource, including:
- Tenant Property Search & Filter Screen
- Property Details Screen
- Saved Properties Screen
- Viewing Request Form & Viewing Requests List Screen
- Landlord Dashboard & Property Management Screens
- User Profile Screen

Do NOT use this skill for backend-only changes or static screens without API interaction.

---

## 2. What Information Must Be Checked First

Before creating the mobile screen:
1. **PRD UI & Screen Specifications:** Check `PRD.md` Section 11 ("Mobile Screens"), Section 12 ("Navigation"), Section 14 ("Error Handling"), and Section 15 ("Empty States").
2. **Mobile Standards:** Read `.agents/rules/mobile-standard.md` for component rules, accessibility guidelines, and theme tokens.
3. **API Contracts:** Check the target endpoint specification in `.agents/rules/api-standard.md` to confirm request payloads, query parameters, and response structures.
4. **Existing Components & Navigation:** Inspect `mobile/src/components/ui/` and `mobile/src/navigation/` to reuse existing primitives and navigators.

---

## 3. Preconditions

- Backend API endpoint is implemented and accessible (or mocked with realistic contract data).
- `apiClient` with automatic Bearer token injection and error handling is available in `mobile/src/services/api/`.
- React Navigation setup and typed navigation param lists are initialized.

---

## 4. Step-by-Step Workflow

### Step 1: Define TypeScript Types & Contracts
In `mobile/src/types/<feature>.ts`:
- Define response DTOs matching the backend API envelope:
  ```ts
  export interface PropertySummary {
    id: string;
    title: string;
    price: number;
    rentalPeriod: 'YEARLY' | 'MONTHLY';
    propertyType: string;
    bedrooms: number;
    bathrooms: number;
    city: string;
    area: string;
    coverImageUrl?: string;
    isFavourited?: boolean;
  }
  ```
- Define form input types and Zod schemas if the screen handles user input.

### Step 2: Create or Update the API Service
In `mobile/src/services/api/<feature>Api.ts`:
- Implement typed functions that call the backend via `apiClient`:
  ```ts
  export const propertyApi = {
    getProperties: async (params?: PropertyFilterParams): Promise<PaginatedResponse<PropertySummary>> => {
      const response = await apiClient.get('/properties', { params });
      return response.data;
    },
    getPropertyById: async (id: string): Promise<ApiResponse<PropertyDetail>> => {
      const response = await apiClient.get(`/properties/${id}`);
      return response.data;
    },
  };
  ```

### Step 3: Implement Custom Data Hook
In `mobile/src/hooks/use<Feature>.ts`:
- Manage loading, error, data, and refetch state:
  ```ts
  export function useProperties(filters?: PropertyFilterParams) {
    const [data, setData] = useState<PropertySummary[]>([]);
    const [isLoading, setIsLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);

    const fetchProperties = useCallback(async () => {
      setIsLoading(true);
      setError(null);
      try {
        const result = await propertyApi.getProperties(filters);
        setData(result.data);
      } catch (err: any) {
        setError(err.response?.data?.error?.message || 'Failed to load properties');
      } finally {
        setIsLoading(false);
      }
    }, [filters]);

    useEffect(() => {
      fetchProperties();
    }, [fetchProperties]);

    return { data, isLoading, error, refetch: fetchProperties };
  }
  ```

### Step 4: Build Screen Layout with 4 Mandatory States
In `mobile/src/screens/<role>/<ScreenName>.tsx`:
- Render within `SafeAreaView` from `react-native-safe-area-context`.
- Handle the **4 Mandatory UI States**:
  1. **Loading State:** Render skeleton loader or centered `ActivityIndicator`.
  2. **Empty State:** When `data.length === 0`, render `EmptyState` component with appropriate icon, title, description, and action button matching PRD Section 15.
  3. **Error State:** Render user-friendly error message with a "Retry" button linked to `refetch`.
  4. **Success State:** Render the list or screen content with `RefreshControl` for pull-to-refresh.

### Step 5: Implement Form Validation (If Applicable)
If the screen contains forms (e.g., Request Viewing, Add Property):
- Use `react-hook-form` with `@hookform/resolvers/zod`.
- Render inline field error messages below inputs.
- Wrap with `KeyboardAvoidingView` and `ScrollView` (`keyboardShouldPersistTaps="handled"`).
- Disable submit button and show loading spinner during `isSubmitting`.

### Step 6: Connect to React Navigation
- Add screen to the appropriate navigator (`TenantTabNavigator`, `LandlordTabNavigator`, or `RootNavigator`).
- Type the screen props using `NativeStackScreenProps` or `BottomTabScreenProps`.

### Step 7: Accessibility & Responsive Verification
- Verify interactive touch targets are at least **44x44 dp**.
- Add `accessible={true}`, `accessibilityLabel`, and `accessibilityRole`.
- Test on different screen dimensions using responsive layout principles (Flexbox, no rigid hardcoded pixel widths).

---

## 5. Files or Systems Likely to Be Affected

- `mobile/src/types/<feature>.ts`
- `mobile/src/services/api/<feature>Api.ts`
- `mobile/src/hooks/use<Feature>.ts`
- `mobile/src/screens/<role>/<ScreenName>.tsx`
- `mobile/src/components/<feature>/*`
- `mobile/src/navigation/<Navigator>.tsx`

---

## 6. Validation Requirements

- All 4 UI states (loading, empty, error, success) render correctly.
- Form validation provides immediate inline feedback on invalid input.
- Secure token handling automatically authenticates requests via `apiClient`.
- Pull-to-refresh works smoothly on list views.
- TypeScript compiler (`tsc --noEmit`) passes with zero errors.

---

## 7. Testing Requirements

- **State Rendering:** Verify screen renders loading spinner when fetching, empty state when 0 items returned, and error banner on network failure.
- **User Interactions:** Verify button taps trigger expected navigation or mutation.
- **Form Submission:** Verify invalid inputs block submission and valid inputs call the API correctly.
- **Token Refresh:** Verify that when a 401 error occurs, the client attempts refresh or redirects gracefully to login.

---

## 8. Completion Criteria

- [ ] Screen renders properly and connects to backend API.
- [ ] Loading, Empty, Error, and Success states are explicitly handled.
- [ ] Forms validate input using Zod before submission.
- [ ] Accessibility labels and 44x44 dp touch targets configured.
- [ ] No `any` types used; TypeScript passes cleanly.

---

## 9. Common Mistakes to Avoid

- **Neglecting Empty States:** Showing a blank white screen when 0 results or saved items exist.
- **Direct Fetching in Components:** Placing raw `fetch` calls directly inside screen components instead of using the API service and custom hooks.
- **Displaying Raw Technical Errors:** Showing `AxiosError: Request failed with status code 500` to end users instead of a friendly message.
- **Ignoring Safe Areas:** Placing buttons or headers behind device status bars, notches, or home bars.
- **Hardcoded Dimensions:** Using `width: 375` causing layouts to break on tablets or larger Android devices.
