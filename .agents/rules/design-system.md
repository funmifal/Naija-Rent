# Design System Rules — House Rental

This document defines the official visual design system, brand tokens, typography scale, spacing standards, component architecture, and accessibility rules for the **House Rental** mobile application.

---

## 1. Visual Identity & Design Direction

The House Rental visual experience is designed to feel:
- **Calm & Peaceful:** Searching for a home is a life milestone; the interface should reduce anxiety, not amplify it.
- **Warm & Welcoming:** Grounded earth tones and warm neutrals create a comforting sense of home.
- **Trustworthy & Secure:** Clear hierarchies, honest price presentation, and unambiguous verification statuses foster trust.
- **Modern & Premium:** High craftsmanship, balanced proportions, and generous white space.
- **Human & Accessible:** Legible typography, intuitive touch targets, and natural language.

### What to Avoid
- No corporate "cold blue" real-estate template appearance.
- No neon accents, loud gradients, or distracting decorative elements.
- No heavy dark drop shadows. Use subtle borders (`#E2E6E2`) and elevation `rgba(38, 48, 44, 0.06)`.
- No cluttered cards with tiny illegible facts.
- No random border radii; strictly adhere to the defined radius scale.

---

## 2. Brand Color Tokens

All colors must be referenced exclusively through the centralized token system (`src/theme/colors.ts`).

### 2.1 Primary Brand Colors
- **Forest Green (`#315C4A`):** Core primary brand color. Used for primary buttons, active navigation items, key accents, and emphasized headings.
- **Sage Green (`#6F927F`):** Secondary brand tint. Used for secondary icons, supporting accents, and secondary text highlights.
- **Light Sage (`#E8F0EB`):** Subtle background tint. Used for active chip backgrounds, subtle badge fills, and highlighted containers.

### 2.2 Warm Accents
- **Warm Sand (`#E8DCC8`):** Gentle earthy neutral for avatars, category cards, and warm background sections.
- **Soft Terracotta (`#C98268`):** Emotional accent used for active favourite hearts, special highlights, and featured callouts.
- **Light Terracotta (`#F5E7E1`):** Soft fill for favourite button backgrounds and warm notifications.

### 2.3 Neutrals & Surfaces
- **Cream (`#FAF9F6`):** Primary application background. Gives the app a warm, tactile feel compared to stark pure white.
- **White (`#FFFFFF`):** Surface color for cards, bottom sheets, modals, and input fields.
- **Charcoal (`#26302C`):** High-contrast primary text and heading color.
- **Muted Text (`#68736E`):** Secondary text, labels, metadata, and inactive icons.
- **Border (`#E2E6E2`):** Crisp, subtle borders for cards, dividers, and unselected inputs.

### 2.4 Status Colors
- **Success (`#4E8065`):** Available listings, accepted viewings, verified badges.
- **Warning (`#C48A3A`):** Pending review, pending viewing requests.
- **Error (`#B85C5C`):** Form errors, rejected requests, unavailable properties.
- **Info (`#5B7C92`):** Informational banners and neutral system notices.

---

## 3. Typography Scale

Typography uses **Plus Jakarta Sans** with clean system fallbacks. All text styles use sentence case and avoid excessive bolding.

| Token | Size | Line Height | Weight | Usage |
| :--- | :--- | :--- | :--- | :--- |
| `display` | 32px | 40px | Bold (700) | Hero headlines |
| `h1` | 28px | 36px | Bold (700) | Main screen titles |
| `h2` | 24px | 32px | Bold (700) | Section titles, prominent prices |
| `h3` | 20px | 28px | SemiBold (600) | Card titles, modal headers |
| `bodyLarge` | 16px | 24px | Regular (400) | Lead paragraphs, card titles |
| `body` | 14px | 21px | Regular (400) | Standard body copy, inputs |
| `caption` | 12px | 18px | Medium (500) | Metadata, location text, facts |
| `button` | 14px | 20px | SemiBold (600) | Button labels, interactive triggers |
| `label` | 12px | 18px | SemiBold (600) | Input labels, badge text |

---

## 4. Spacing System (8px Grid)

Use the predefined spacing scale (`src/theme/spacing.ts`):
- `4px` (`xs`): Micro spacing, icon-to-text offsets.
- `8px` (`sm`): Compact padding, tag margins.
- `12px` (`md`): Internal button padding, input margins.
- `16px` (`lg`): Standard horizontal screen padding, card internal padding.
- `20px` (`xl`): Section content spacing.
- `24px` (`2xl`): Generous section gutters.
- `32px` (`3xl`): Major section dividers.
- `40px` (`4xl`): Hero section spacing.
- `48px` (`5xl`): Large screen spacing.
- `64px` (`6xl`): Layout breathing room.

Default horizontal mobile screen padding is **16px**.

---

## 5. Border Radius Scale

Consistent border radii preserve visual harmony:
- `8px` (`sm`): Small badges, status indicators.
- `12px` (`md`): Form inputs, search fields.
- `14px` (`button`): Primary and secondary action buttons.
- `16px` (`lg`): Medium surfaces, dialogs, amenity cards.
- `20px` (`card`): **Property cards** (strict requirement).
- `24px` (`xl`): Large surfaces, bottom sheet top corners.
- `999px` (`pill`): Filter chips, category pills, avatar circles.

---

## 6. Shadows & Elevation

Avoid dark, fuzzy shadows. Elevation is conveyed through clean borders and soft ambient diffusion:
```ts
export const shadows = {
  subtle: {
    shadowColor: '#26302C',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.06,
    shadowRadius: 20,
    elevation: 2,
  },
  card: {
    shadowColor: '#26302C',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.06,
    shadowRadius: 20,
    elevation: 2,
  },
  modal: {
    shadowColor: '#26302C',
    shadowOffset: { width: 0, height: -4 },
    shadowOpacity: 0.1,
    shadowRadius: 24,
    elevation: 8,
  },
};
```

---

## 7. Component Specifications

### 7.1 PropertyCard
- Background: `#FFFFFF`.
- Radius: `20px`.
- Border: `1px solid #E2E6E2`.
- Image: 16:10 aspect ratio with `16px` top/side or flush rounded top.
- Floating `FavouriteButton` in top-right corner over image.
- Status/type pill in top-left corner.
- Price: Formatted Nigerian Naira (`₦2,500,000 / year`) in `H2` bold.
- Title: Truncated to 2 lines max in `BodyLarge` bold.
- Location: Pin icon + location text in `Caption` muted text.
- Facts: Bed, Bath, and Parking icons with numbers in a neat row.

### 7.2 Button
- Minimum touch target: 48px height.
- Variants:
  - `primary`: Forest Green background, white text.
  - `secondary`: Light Sage background, Forest Green text.
  - `outline`: 1px Border, Forest Green text.
  - `ghost`: Transparent background, Forest Green text.
- Interactive states: Pressed opacity 0.85, disabled opacity 0.5.

### 7.3 FilterChip
- Pill radius (`999px`).
- Selected: Background Light Sage (`#E8F0EB`), Border Forest Green (`#315C4A`), Text Forest Green (`#315C4A`).
- Unselected: Background White (`#FFFFFF`), Border Neutral (`#E2E6E2`), Text Charcoal (`#26302C`).

### 7.4 Bottom Navigation
- Minimal container height: 60px - 64px.
- Background: `#FFFFFF` with top border `1px solid #E2E6E2`.
- Active tint: Forest Green (`#315C4A`).
- Inactive tint: Muted Text (`#68736E`).
- 24px Lucide icons with 12px Medium labels.

---

## 8. Accessibility Requirements

1. **Touch Target Size:** Minimum 44x44 dp for all buttons, icons, and chips; prefer 48x48 dp.
2. **Accessible Labels:** Every interactive element must declare `accessible={true}` and descriptive `accessibilityLabel`.
3. **Contrast:** Text contrast must meet or exceed WCAG AA (minimum 4.5:1 ratio against background).
4. **Color Independence:** Color must never be the only indicator of state. Always pair color with text or icons.
