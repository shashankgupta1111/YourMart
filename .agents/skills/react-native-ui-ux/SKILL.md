---
name: react-native-ui-ux
description: Design and implementation of premium mobile interfaces, smooth 60fps animations, haptic feedback, accessibility, and micro-interactions for YourMart mobile apps. Use when building UI components, styling screens, implementing bottom sheets, animations, or polishing mobile UX.
---

# React Native UI/UX Design System for YourMart

YourMart delivers a consumer-grade, lightning-fast shopping experience that rivals top hyperlocal delivery apps. The mobile UI must feel tactile, responsive, and visually refined across diverse Android and iOS devices.

## 1. Design Tokens & Visual Language

- **Primary Brand Color**: `#10B981` (Emerald Green - Trust, freshness, local commerce)
- **Secondary Accent**: `#F59E0B` (Amber - Promotions, ratings, quick actions)
- **Surface & Background**:
  - Dark Surface: `#111827`
  - Light Background: `#F9FAFB`
  - Card Background: `#FFFFFF`
  - Border Subdued: `#E5E7EB`
- **Typography**: System font hierarchy (`SF Pro` on iOS, `Roboto` on Android) with consistent scaling:
  - Display: 28px / bold
  - Headline: 20px / semi-bold
  - Body: 14px / regular
  - Caption: 12px / medium
  - Price: 16px / bold tabular figures (`fontVariant: ['tabular-nums']`)

## 2. Core UI Components Standards

### Premium Bottom Sheet Pattern (`@gorhom/bottom-sheet`)
Use interactive bottom sheets for cart previews, address selection, and variant pickers:
- Enable backdrop tap to dismiss.
- Spring-physics snapping (`snapPoints={['25%', '50%', '90%']}`).
- Keep keyboard handling smooth (`android_keyboardInputMode="adjustResize"`).

### Tactile Feedback & Haptics
- Trigger light haptic feedback on adding items to cart, toggling favorite shops, or selecting address pills using `react-native-haptic-feedback`.
- Button tap states should have an immediate subtle opacity change or scale transition (`Pressable` with `useAnimatedStyle` or `activeOpacity={0.7}`).

### Smooth 60 FPS Animations (`react-native-reanimated`)
- Perform all animations on the UI thread using `react-native-reanimated` v3.
- Animate cart counter badges with bounce / spring interpolations.
- Order tracking milestone bar should smoothly fill progress indicators.

## 3. Critical Mobile UX Patterns

1. **Shop Distance & Status Badges**:
   - Prominently display delivery time estimate (`20-30 min`) and distance (`1.2 km`).
   - Clearly badge shop availability:
     - `OPEN` (Green pill)
     - `CLOSING SOON` (Amber pill)
     - `CLOSED` (Muted gray pill with opening time)
2. **Floating Action Cart Bar**:
   - When items are in the cart for the active shop, display a sticky bottom bar showing item count, total price, and "View Cart" CTA with chevron.
3. **Skeleton Loading States**:
   - Replace generic spinners with shimmer skeletons mimicking product card shapes (`react-native-skeleton-content` or custom reanimated shimmer).
4. **Empty & Error States**:
   - Friendly vector illustration, descriptive message, and an actionable retry CTA.
5. **Accessibility**:
   - Minimum touch target: 44x44 dp.
   - Screen reader labels on icon-only buttons (`accessibilityLabel="Add to cart"`).
