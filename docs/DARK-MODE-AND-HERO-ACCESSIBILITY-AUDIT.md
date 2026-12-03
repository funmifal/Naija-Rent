# House Rental — Hero White-Text Contrast & Dark Mode Accessibility Audit Report

**Audit Type:** Pre-Implementation Accessibility, Contrast & Theme Architecture Audit  
**Scope:** Full Mobile Application (`mobile/app/**`, `mobile/src/**`, `mobile/app.json`, `mobile/src/theme/**`)  
**Standard:** WCAG 2.1 Level AA (`>= 4.50:1` normal text, `>= 3.00:1` large text / UI icons) & AAA (`>= 7.00:1`)  
**Generated Token File:** [`docs/dark-mode-tokens.json`](file:///Users/mac/Desktop/Naija%20Rent/docs/dark-mode-tokens.json)  
**Implementation Status:** **IMPLEMENTED & VERIFIED** (Light + Dark tokens, `ThemeProvider`, 56 files migrated, WCAG 2.1 AA/AAA automated tests, `typecheck`, `lint`, and Metro `expo export` passing)

---

## 1. Executive Summary

A full codebase scan and programmatic WCAG 2.1 contrast audit was performed across all **56 themed components/screens**, **129 inverse/white color usages**, **21 hardcoded color literals**, and all **hero, banner, badge, and image-overlay surfaces**.

### Key Findings
1. **Light Mode Hero & White-Text Contrast:**
   - Primary Forest Green hero CTA banners (`ctaBanner` on Tenant Home, `createCard` on Landlord Dashboard) pass WCAG AAA (**7.61:1**) for `#FFFFFF` text over `#315C4A`.
   - However, **5 concrete WCAG contrast failures** exist in Light Mode today:
     - `colors.imageOverlay` (`rgba(38, 48, 44, 0.30)`) fails catastrophically for white text over bright photos (**1.81:1** on `#FFFFFF`, **2.24:1** on light sky `#DCE6EC`).
     - White badge/button text on `colors.error` (`#B85C5C`) scores **4.45:1**, failing the `4.50:1` AA threshold for small badges and buttons (`notificationBadgeText`, `badgePillText`, admin Suspend Confirm button).
     - `StatusBadge` text fails `4.50:1` AA for Warning (**2.78:1**), Error (**3.93:1**), and Success (**4.03:1**).
     - `contact-host.tsx` Role Badge (`#224033` on `#6F927F`) scores **3.30:1**, failing AA for 10px text.
2. **Dark Mode & Browser/Device Automatic Theme Readiness — NOT YET SUPPORTED:**
   - `mobile/app.json` locks `"userInterfaceStyle": "light"` (line 9), preventing OS/browser `prefers-color-scheme: dark` propagation.
   - `mobile/app/_layout.tsx` hardcodes `<StatusBar style="dark" />` (line 38).
   - **56 files** call `StyleSheet.create(...)` with module-level static `colors.*` imports, which cannot react dynamically to OS/browser dark mode changes.
   - **14 critical Dark Mode breakage points** were identified where naively switching `colors.ts` to dark values would render **invisible text/icons** (e.g., `color: colors.surface` used for white text on dark/green pills, `backgroundColor: colors.textPrimary` used for a dark button with white text, `rgba(255,255,255,0.92)` floating buttons paired with `colors.textPrimary`, and `colors.primary` doing double-duty as both a light text accent and a dark button background).
3. **Harmonious Dark Mode Color Tokens Generated & Verified:**
   - Generated and mathematically verified in [`docs/dark-mode-tokens.json`](file:///Users/mac/Desktop/Naija%20Rent/docs/dark-mode-tokens.json).
   - Grounded in **Night Forest Slate** (`#101513`), **Elevated Pine Slate** (`#18201D`), and **Warm Alabaster** (`#F2F0EB`)—preserving the calming Forest Green, Warm Sand, and Soft Terracotta brand identity without harsh `#000000` black or cold blue-grays.
   - **22 / 22** foreground/background token pairs pass **WCAG 2.1 AA (`>= 4.50:1`)** in both Light and Dark modes (with **13+ pairs reaching AAA `>= 7.00:1`**).

---

## 2. Audit Part A — Hero Text & White Text Across All Screens

Every screen, hero banner, primary CTA, floating badge, and image scrim was tested for `#FFFFFF` / `textInverse` / `surface` visibility across all device brightness and OS rendering conditions.

### 2.1 Hero Headlines & Screen Titles (Currently Dark Charcoal, Not White)
- **Welcome Hero** (`mobile/app/(auth)/welcome.tsx:59-86`) & **Splash Screen** (`mobile/src/components/ui/AppSplashScreen.tsx:58-66`): `typography.display` (`32px Bold`) uses `colors.textPrimary` (`#26302C`) on `colors.background` (`#FAF9F6`) = **12.94:1 (AAA)**.
- **Public Discovery / Tenant Home / Landlord / Admin Titles** (`(public)/index.tsx`, `(tenant)/(tabs)/*.tsx`, `(landlord)/(tabs)/*.tsx`, `(admin)/index.tsx`): `textPrimary` on `background` = **12.94:1 (AAA)**.
- **Device/Browser Risk:** If an Android OEM "Force Dark" heuristic or browser dark-mode extension inverts `#FAF9F6` without dark-mode CSS/RN tokens, dark `#26302C` hero text becomes unreadable against a forced dark background. Supporting explicit `userInterfaceStyle: "automatic"` with verified dark tokens eliminates heuristic inversion failures.

### 2.2 White Text (`#FFFFFF`) Contrast Matrix (Measured Current State)

| Screen / Component | Element & File Reference | Foreground | Background | Ratio | WCAG 2.1 Result | Verdict / Action Required |
|---|---|---|---|---|---|---|
| **Tenant Home Hero Banner** | `ctaTitle` (`app/(tenant)/(tabs)/index.tsx:419-424`) | `#FFFFFF` (`colors.white`) | `#315C4A` (`colors.primary`) | **7.61:1** | **PASS AAA** | Keep solid `#315C4A` (light) / `#2B5846` (dark) via `primarySolid` so white hero text always passes. |
| **Tenant Home Hero Subtitle** | `ctaSubtitle` (`app/(tenant)/(tabs)/index.tsx:425-429`) | `#E8F0EB` (`colors.primarySurface`) | `#315C4A` (`colors.primary`) | **6.56:1** | **PASS AA** | **DARK MODE BREAK:** `primarySurface` becomes `#1B2D25` in dark mode (`1.92:1` FAIL). Must switch to `onPrimarySolidMuted` (`#DFECE5`). |
| **Tenant Home Hero Icon** | `ctaArrowCircle` icon (`app/(tenant)/(tabs)/index.tsx:278,434`) | `#FFFFFF` | `rgba(255,255,255,0.2)` on `#315C4A` | **4.57:1** | **PASS AA/UI** | Safe if parent uses `primarySolid`. |
| **Landlord Hero Action Card** | `createTitle` (`app/(landlord)/(tabs)/index.tsx:442-446`) | `#FFFFFF` (`colors.textInverse`) | `#315C4A` (`colors.primary`) | **7.61:1** | **PASS AAA** | Must bind fill to `primarySolid` (`#2B5846` dark). |
| **Landlord Hero Subtitle** | `createSubtitle` (`app/(landlord)/(tabs)/index.tsx:447-450`) | `rgba(255,255,255,0.85)` | `#315C4A` (`colors.primary`) | **6.06:1** | **PASS AA** | Tokenize via `onPrimarySolidMuted` (`#DFECE5`). |
| **Landlord Hero Plus Icon** | `<Icon name="plus" color={colors.surface} />` (`app/(landlord)/(tabs)/index.tsx:116`) | `colors.surface` | `#315C4A` | **7.61:1** | **BREAKS IN DARK MODE** | Misuses `colors.surface` as white! In dark mode `colors.surface` is `#18201D` -> invisible. Change to `onPrimarySolid`. |
| **Landlord Listings & Photos** | `newListingButtonText`, `photoCountText`, `submitBtnText`, `coverBadgeText`, `makeCoverText` (`listings.tsx:520,591,734`, `photos.tsx:647,667`) | `colors.surface` | `colors.primary` or `rgba(0,0,0,0.65)` | **7.00–7.61:1** | **BREAKS IN DARK MODE** | Misuses `colors.surface` as white text! In dark mode turns dark `#18201D` on dark pill. Must use `onPrimarySolid` / `onImageOverlay`. |
| **Property Image Gallery Counter** | `counterBadge` / `counterText` (`ImageGallery.tsx:160-169`) | `#FFFFFF` | `rgba(0,0,0,0.65)` over `#FFFFFF` photo | **7.00:1** | **PASS AAA** | Strengthen to `imageOverlay` (`rgba(16,21,19,0.74)`) -> **7.93:1+**. |
| **Theme `imageOverlay` Token** | `colors.imageOverlay` (`src/theme/colors.ts:48`) | `#FFFFFF` | `rgba(38,48,44,0.30)` over `#FFFFFF` photo | **1.81:1** | **FAIL (<3.0:1)** | **CRITICAL:** Too translucent for white hero text over bright photos (`2.24:1` over sky `#DCE6EC`). Increase to `0.72–0.74` opacity (**7.00–7.93:1**). |
| **Primary Buttons & Active Chips** | `Button.tsx:211`, `FilterChip.tsx:128`, `SearchBar.tsx:82`, `ViewingRequestCard.tsx:471,484`, `request-viewing.tsx:447,475`, `(public)/index.tsx:288`, `explore.tsx:239`, `notifications.tsx:347` | `#FFFFFF` | `colors.primary` (`#315C4A`) | **7.61:1** | **BREAKS IF `primary` LIGHTENED** | Must use `primarySolid` + `onPrimarySolid` so `#FFFFFF` retains `>= 7.61:1` in both modes. |
| **Notification / Admin Badges** | `notificationBadgeText`, `badgePillText` (`(tenant)/(tabs)/index.tsx:349`, `(landlord)/(tabs)/index.tsx:398`, `(admin)/index.tsx:380`) | `#FFFFFF` | `colors.error` (`#B85C5C`) | **4.45:1** | **FAIL AA (<4.5:1)** | Fails `4.50:1` for 10px text in Light Mode! Replace bg with `errorSolid` (`#B03E3E` = **5.83:1** light / `#A83F3F` = **6.09:1** dark). |
| **Admin Suspend Confirm Btn** | `modalConfirmBtn` (`(admin)/user/[id].tsx:624-627`) | `#FFFFFF` | `colors.error` (`#B85C5C`) | **4.45:1** | **FAIL AA (<4.5:1)** | Replace bg with `errorSolid` (**5.83:1** light / **6.09:1** dark). |
| **Admin Resolve Confirm Btn** | `actionBtnSuccess`, `modalConfirmResolveBtn` (`(admin)/report/[id].tsx:721,747`) | `#FFFFFF` | `colors.success` (`#4E8065`) | **4.57:1** | **BORDERLINE / DARK FAIL** | Barely passes in light; drops to ~2.4:1 if `success` is lightened for dark mode. Use `successSolid` (**6.25:1** light / **6.32:1** dark). |
| **Admin Dismiss Confirm Btn** | `modalConfirmDismissBtn` (`(admin)/report/[id].tsx:751-754`) | `#FFFFFF` | `colors.textPrimary` (`#26302C`) | **13.62:1** | **CATASTROPHIC DARK FAIL** | In dark mode `textPrimary` becomes `#F2F0EB` -> white text on `#F2F0EB` (**1.12:1**, invisible!). Must use `primarySolid` or dark slate solid token. |
| **Saved Property Heart Badge** | `heartButtonActive` (`PropertyCard.tsx:126,261`, `ImageGallery.tsx:94,154`) | `#FFFFFF` | `colors.accentTerracotta` (`#C98268`) | **3.05:1** | **BARELY UI AA (3.0:1)** | Use `accentTerracottaSolid` (`#B05F45` = **4.60:1 AA**) so white icon stands out cleanly in both modes. |

---

## 3. Audit Part B — Dark Mode Architectural & Component Readiness

### 3.1 Root Configuration & Native OS/Browser Integration Gaps
1. **`mobile/app.json` (lines 9–14):**
   - Currently `"userInterfaceStyle": "light"`. Must become `"userInterfaceStyle": "automatic"` so iOS, Android, and web browsers propagate system `prefers-color-scheme: dark` to React Native's `useColorScheme()`.
   - Splash screen `"backgroundColor": "#FAF9F6"` is light-only; Expo splash supports an optional `dark` object (`"dark": { "backgroundColor": "#101513", ... }`).
2. **`mobile/app/_layout.tsx` (line 38):**
   - `<StatusBar style="dark" />` must become `<StatusBar style={isDark ? 'light' : 'dark'} />`.
3. **Static `StyleSheet.create` in 56 Files:**
   - All 32 route files in `mobile/app/` and 24 files in `mobile/src/components/` evaluate `colors.*` once at module load inside `StyleSheet.create(...)`.
   - Switching to dark mode at runtime (system toggle or in-app preference) requires a `ThemeContext` (`useTheme()`) and memoized dynamic styles (`useMemo(() => createStyles(colors), [colors])`).
4. **Hardcoded Light-Only Hex & RGBA Literals (21 occurrences outside `src/theme/`):**
   - `app/modals/contact-host.tsx:455,459`: `'#FDF2F0'`, `'#F5C6CB'` -> `colors.errorSurface`, `colors.error`
   - `app/modals/report.tsx:378`: `'#F3F8F5'` -> `colors.primarySurface`
   - `app/modals/request-viewing.tsx:491`: `'#FDECEA'` -> `colors.errorSurface`
   - `app/viewing-request/[id].tsx:561`: `'#EAF5EC'` -> `colors.successSurface`
   - `app/notifications.tsx:382`: `'#F3F8F5'` -> `colors.primarySurface`
   - `PropertyCard.tsx:254`, `ImageGallery.tsx:148`, `IconButton.tsx:88,90`, `photos.tsx:670`, `PropertyLocationMap.tsx:180,197`: `'rgba(255, 255, 255, 0.85–0.92)'` and `colors.white` floating pills paired with `colors.textPrimary` or `colors.textMuted`! In dark mode, `textPrimary` (`#F2F0EB`) on a white pill (`rgba(255,255,255,0.92)`) becomes **1.14:1 invisible**! Must migrate to `colors.floatingSurface` + `colors.floatingBorder`.
   - `PropertyLocationMap.tsx:140,148,156`: hardcoded `rgba(30, 92, 59, ...)` rings -> `mapRingSubtle`, `mapRingMedium`, `mapRingStrong`.
5. **Other Light Mode Accessibility Fixes Found During Audit:**
   - `StatusBadge.tsx`: Light mode `warning` (`#C48A3A` on `#FDF6EB` = **2.78:1 FAIL**), `success` (`#4E8065` on `#EAF3ED` = **4.03:1 FAIL**), `error` (`#B85C5C` on `#FBEEEE` = **3.93:1 FAIL**), `info` (`#5B7C92` on `#EEF4F8` = **4.15:1 FAIL**). Fixed in [`docs/dark-mode-tokens.json`](file:///Users/mac/Desktop/Naija%20Rent/docs/dark-mode-tokens.json) (`warning: #8A5B14`, `success: #2E6346`, `error: #9E3D3D`, `info: #406075`) raising all light-mode badges to **5.45:1 – 6.20:1 (AA)**.
   - `app/modals/contact-host.tsx:376-387`: `roleBadge` (`#224033` on `#6F927F` = **3.30:1 FAIL**). Should use `colors.primarySurface` background with `colors.primary` text (**6.56:1** light / **6.64:1** dark).
6. **Theme-Aware Native Controls (`Switch`, `RefreshControl`, `TextInput`, `Shadows`):**
   - `TextInput` (`Input.tsx`, `SearchBar.tsx`, `FilterBottomSheet.tsx`) should receive `keyboardAppearance={isDark ? 'dark' : 'light'}` and `selectionColor={colors.primary}`.
   - `RefreshControl` (`ScreenContainer.tsx` and list screens) should pass `progressBackgroundColor={colors.surface}` and `tintColor={colors.primary}`.
   - `Switch` (`create.tsx`, `edit.tsx`) should set theme-aware `trackColor` and `thumbColor`.
   - `shadows.ts`: In dark mode, subtle `#26302C` shadows at `0.06` opacity disappear; elevation must combine crisp `borderColor: '#2E3B35'` with deeper `#000000` shadows for modals and floating controls.

---

## 4. Generated Dark Mode Color Tokens (Harmonious & Accessible)

Saved to [`docs/dark-mode-tokens.json`](file:///Users/mac/Desktop/Naija%20Rent/docs/dark-mode-tokens.json).

### 4.1 Design Harmony Rationale
- **Forest Charcoal Canvas (`#101513`) & Pine Slate Surfaces (`#18201D`, `#212B27`):** Derived by preserving the exact warm-forest hue (`~154°`) of Charcoal (`#26302C`), preventing clinical pure-black OLED smearing or cold blue-gray contrast.
- **Warm Alabaster Typography (`#F2F0EB`) & Sage Gray (`#A1AEA8`):** Echoes the warmth of Cream (`#FAF9F6`) without harsh `#FFFFFF` halation on long reading sessions.
- **Split Accent vs. Solid Brand Tokens (`primary` vs `primarySolid`):** Solves the mathematical impossibility of a single green passing `>= 4.5:1` against *both* dark surfaces and white hero text. Interactive text/icons brighten to Luminous Sage (`#75BE9F`), while solid buttons and hero banners keep Deep Forest (`#2B5846`) with pure white `#FFFFFF` text (**8.12:1 AAA**).

### 4.2 Full Dark Mode Contrast Verification Results (Measured via Script)

| Token Pair & UI Role | Foreground | Background | Contrast Ratio | WCAG 2.1 |
|---|---|---|---|---|
| **Primary Body & Hero Titles** (`textPrimary` on `background`) | `#F2F0EB` | `#101513` | **16.19:1** | **AAA** |
| **Card / Modal Headings** (`textPrimary` on `surface`) | `#F2F0EB` | `#18201D` | **14.60:1** | **AAA** |
| **Input / Recessed Text** (`textPrimary` on `surfaceMuted`) | `#F2F0EB` | `#212B27` | **12.81:1** | **AAA** |
| **Muted Captions on Canvas** (`textMuted` on `background`) | `#A1AEA8` | `#101513` | **8.02:1** | **AAA** |
| **Muted Captions on Card** (`textMuted` on `surface`) | `#A1AEA8` | `#18201D` | **7.23:1** | **AAA** |
| **Muted Captions on Input** (`textMuted` on `surfaceMuted`) | `#A1AEA8` | `#212B27` | **6.35:1** | **AA** |
| **Primary Links & Active Icons** (`primary` on `background`) | `#75BE9F` | `#101513` | **8.45:1** | **AAA** |
| **Prices & Action Links on Cards** (`primary` on `surface`) | `#75BE9F` | `#18201D` | **7.62:1** | **AAA** |
| **Active Chips & Badges** (`primary` on `primarySurface`) | `#75BE9F` | `#1B2D25` | **6.64:1** | **AA** |
| **Hero CTA Banners & Primary Buttons** (`onPrimarySolid` on `primarySolid`) | `#FFFFFF` | `#2B5846` | **8.12:1** | **AAA** |
| **Hero Banner Subtitles** (`onPrimarySolidMuted` on `primarySolid`) | `#DFECE5` | `#2B5846` | **6.67:1** | **AA** |
| **Warm Sand Avatars** (`onAccentWarm` on `accentWarm`) | `#E8DCC8` | `#2D2720` | **10.90:1** | **AAA** |
| **Channel Notices** (`textPrimary` on `accentWarm`) | `#F2F0EB` | `#2D2720` | **12.96:1** | **AAA** |
| **Saved Heart Icon** (`white` on `accentTerracottaSolid`) | `#FFFFFF` | `#B05F45` | **4.60:1** | **AA** |
| **Success Badge** (`success` on `successSurface`) | `#6EC294` | `#192E23` | **6.73:1** | **AA** |
| **Success Solid CTA / Check Circle** (`white` on `successSolid`) | `#FFFFFF` | `#2E6B4B` | **6.32:1** | **AA** |
| **Warning Badge** (`warning` on `warningSurface`) | `#E5AA52` | `#302516` | **7.28:1** | **AAA** |
| **Error Badge / Banner** (`error` on `errorSurface`) | `#EC8B8B` | `#331E1E` | **6.42:1** | **AA** |
| **Error Solid Badge / Suspend CTA** (`white` on `errorSolid`) | `#FFFFFF` | `#A83F3F` | **6.09:1** | **AA** |
| **Info Badge** (`info` on `infoSurface`) | `#7FA8C4` | `#1B2730` | **6.02:1** | **AA** |
| **White Hero Text on Photo Scrim** (`onImageOverlay` on `imageOverlay` over `#FFFFFF`) | `#FFFFFF` | `rgba(16,21,19,0.74)` | **7.93:1** | **AAA** |
| **Floating Controls over Photos** (`textPrimary` on `floatingSurface` over `#FFFFFF`) | `#F2F0EB` | `rgba(24,32,29,0.90)` | **10.86:1** | **AAA** |

---

## 5. Implementation & Verification Summary

All audit items have been implemented and verified across the mobile codebase (`backend/` and Prisma schemas untouched):
1. **Token Architecture (`mobile/src/theme/`):**
   - Updated [`colors.ts`](file:///Users/mac/Desktop/Naija%20Rent/mobile/src/theme/colors.ts) to export `ThemeColors`, `ColorScheme`, `ThemePreference`, `resolveColorScheme`, `lightColors`, `darkColors`, `getThemeColors`, and backwards-compatible `colors = lightColors`, splitting interactive `primary` from solid hero/CTA tokens (`primarySolid`, `onPrimarySolid`, `onPrimarySolidMuted`, `onAccentWarm`, `accentTerracottaSolid`, `errorSolid`, `successSolid`, `floatingSurface`, `floatingBorder`, `imageOverlay`, `onImageOverlay`, and `mapRing*`).
   - Updated [`shadows.ts`](file:///Users/mac/Desktop/Naija%20Rent/mobile/src/theme/shadows.ts) (`ThemeShadows`, `lightShadows`, `darkShadows`, `getThemeShadows`) and [`index.ts`](file:///Users/mac/Desktop/Naija%20Rent/mobile/src/theme/index.ts) (`getTheme`).
2. **Theme Provider & System/Browser Sync:**
   - Created [`ThemeContext.tsx`](file:///Users/mac/Desktop/Naija%20Rent/mobile/src/context/ThemeContext.tsx) (`ThemeProvider`, `useTheme()`, `useThemedStyles()`) subscribing to React Native `useColorScheme()` with persisted `'system' | 'light' | 'dark'` preference (`hr_theme_preference` in `secureStore`), plus Appearance selectors in Tenant & Landlord Profile screens.
   - Updated [`app.json`](file:///Users/mac/Desktop/Naija%20Rent/mobile/app.json) to `"userInterfaceStyle": "automatic"` with dark splash background `#101513`.
   - Updated [`_layout.tsx`](file:///Users/mac/Desktop/Naija%20Rent/mobile/app/_layout.tsx) and all route group layouts to wrap with `ThemeProvider` and dynamically toggle `<StatusBar style={isDark ? 'light' : 'dark'} />`.
3. **Component & Screen Migration (56 Files):**
   - Migrated all 25 UI/property components and all app/modal screens to `useTheme()` / `useThemedStyles()`, replacing white-text `colors.surface` misuses, low-contrast badges/overlays, and hardcoded hex/rgba literals.
4. **Verification Results:**
   - **TypeScript (`npm run typecheck`):** Passed (`tsc --noEmit`, exit code `0`).
   - **ESLint (`npm run lint`):** Passed (`0` errors, exit code `0`).
   - **Automated Mobile Tests (`npm test`):** `18 passed, 0 failed, 18 total` (`106ms`), including 22 Light + 22 Dark WCAG 2.1 contrast assertions in [`theme-tokens.test.ts`](file:///Users/mac/Desktop/Naija%20Rent/mobile/test/theme-tokens.test.ts).
   - **Production Metro Export (`npx expo export`):** Passed (`0` errors) — iOS bundle (`1377 modules`, `3.3MB`) and Android bundle (`1372 modules`, `3.3MB`).
