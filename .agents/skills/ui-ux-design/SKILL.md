---
name: ui-ux-design
description: UI/UX design systems, Nielsen Norman usability heuristics, accessibility (a11y), design tokens, empty states, and micro-interactions for YourMart applications. Use when designing user interfaces, evaluating design flows, specifying component UX, or improving accessibility.
---

# UI/UX Design System & Usability Standards for YourMart

YourMart brings local retail online. The UX must be dead simple for diverse audiences: fast-moving shoppers, busy local shopkeepers who may have low tech literacy, and delivery fleet riders operating on two-wheelers in sunlight.

## 1. Persona-Driven UX Guidelines

### 1. Customer Persona (Frictionless Quick-Commerce)
- **Zero Confusion on Cart**: Clear indicators showing which shop the cart belongs to.
- **Location Transparency**: Always show selected delivery address at the top bar with distance and estimated time of delivery.
- **One-Tap Reorder**: Customer can reorder their standard grocery or medicine basket with 1 click.

### 2. Vendor Persona (High Volume, Low Tech Overhead)
- **Loud, Persistent Audio Alert**: New orders play an unmistakable ringing chime until answered.
- **Single Big Action Buttons**: "Accept Order (Prep time: 15m)" and "Reject" buttons with distinct high-contrast colors.
- **Instant Stock Toggle**: Quick switch to mark an item "Out of Stock for Today" without navigating deep menus.

### 3. Delivery Fleet Persona (Glanceable, Glove-Friendly)
- **High Contrast in Sunlight**: Dark typography on high-contrast backgrounds.
- **Big Tap Targets**: Buttons $\ge 48 \times 48\text{ dp}$.
- **One-Touch Actions**: "Call Customer", "Navigate in Google Maps", "Slide to Confirm Delivery".

## 2. Design Tokens Matrix

```text
Spacing:    4px (xs), 8px (sm), 16px (md), 24px (lg), 32px (xl), 48px (2xl)
Radius:     4px (subtle), 8px (component), 16px (card/sheet), 9999px (pill)
Shadows:
  - Low:    0 1px 2px rgba(0,0,0,0.05)
  - Medium: 0 4px 6px rgba(0,0,0,0.1)
  - High:   0 10px 15px rgba(0,0,0,0.15) (Modals, bottom sheets)
```

## 3. Usability Principles
1. **Never Show a Blank Screen**: Always display shimmer skeletons or friendly illustration empty states with a direct call to action.
2. **Prevent Accidental Destructive Actions**: Rejections, cancellations, and shop pauses require explicit confirmation dialogs.
3. **Optimistic Feedback**: When user taps "Add to Cart", update UI instantly and reconcile with backend in the background.
