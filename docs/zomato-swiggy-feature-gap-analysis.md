# YourMart — Feature Gap Analysis vs. Zomato & Swiggy

> **Date:** December 20, 2026  
> **Scope:** Full-stack comparison across `apps/api`, `apps/mobile-app` (Customer, Vendor, Delivery), `apps/admin-panel`, and `apps/api/prisma/schema.prisma`.

---

## 1. Executive Summary

YourMart already has a strong hyperlocal marketplace foundation:
- **Customer:** Phone/Google OTP auth, PostGIS nearby shop discovery, category & search browsing, isolated single-shop cart, checkout preview with fee breakdown, Razorpay & COD payments, 6-digit handover OTP tracking, order cancellation, and push/in-app notifications.
- **Vendor:** KYC onboarding & documents, multi-shop management, shop hours & delivery settings, catalogue & bulk product creation, atomic inventory & low-stock alerts, live order ringtone/status management, and vendor SaaS subscriptions.
- **Delivery Partner:** KYC onboarding, online/offline availability, open jobs feed, job accept/pickup/deliver with OTP, manual location pings, and basic earnings view.
- **Admin Panel:** Dashboard, user/vendor/shop/delivery approvals, orders & payments overview, refunds, coupons creation, RBAC roles, feature flags, mobile app version gating, and audit logs.

To reach feature parity with mature hyperlocal platforms like **Zomato** and **Swiggy**, the following gaps should be addressed across customer experience, checkout/loyalty, merchant tooling, fleet dispatch, and platform operations.

---

## 2. Detailed Feature Gap Breakdown

### 2.1 Customer Experience (Core)

| Feature | Current State in YourMart | Missing vs. Zomato / Swiggy |
| :--- | :--- | :--- |
| **Live Map Tracking & Dynamic ETA** | `DeliveryTrackingEvent` table exists and drivers can post manual location pings in `ActiveTripScreen.tsx`. `OrderTrackingScreen.tsx` shows only a status stepper and handover OTP. | Interactive live map with animated rider marker, route polyline, real-time ETA countdown, and continuous background GPS streaming from the driver app. |
| **Ratings & Reviews** | `Review` model exists in `schema.prisma`, but has **no API endpoints or UI**. | Post-delivery rating prompt, shop ratings, per-item ratings, delivery partner ratings, photo reviews, rating summaries on shop/product cards, and vendor replies. |
| **In-App Help Center & Dispute Resolution** | Only admin-initiated full refunds exist (`POST /admin/payments/refund`). | Self-serve order issue reporting (*missing item*, *damaged/spilled*, *wrong item*, *late delivery*) with photo upload, automated/live support chat, and instant partial/item-level refunds. |
| **Customer–Rider & Shop Communication** | No in-app calling or messaging. | Masked phone calling (IVR/proxy for privacy) and in-app chat with quick presets (*"Leave at door"*, *"Don't ring bell"*, *"At the gate"*). |
| **Product Variants, Add-ons & Dietary Tags** | `ProductVariant` exists in `schema.prisma`, but `CartItem` and `OrderItem` only reference `shopProductId`. | Variant selection (size/weight/pack) persisted in cart & orders, customizable add-on groups (toppings/extras), veg/non-veg/egg indicators, allergen/nutrition info, and *"Frequently Bought Together"* upsells. |
| **Discovery, Filters & Merchandising** | Basic text search and category browsing on `HomeScreen.tsx`. | Multi-facet filtering & sorting (Rating 4.0+, fastest delivery, price, pure veg, offers, open now), favorite/bookmarked shops & items, home promotional banners/carousels, curated collections, and shareable deep links. |
| **One-Tap Reorder** | `OrdersHistoryScreen.tsx` lists past orders with pagination only. | One-tap *"Reorder"* button that checks current stock/prices and repopulates the cart. |

---

### 2.2 Checkout, Payments & Loyalty

| Feature | Current State in YourMart | Missing vs. Zomato / Swiggy |
| :--- | :--- | :--- |
| **Browseable Coupons & Offers Engine** | `CheckoutScreen.tsx` has a manual coupon text input (`CartScreen.tsx` shows a hardcoded `WELCOME50` hint). Admin can create basic `Coupon` records. | Public *"Available Coupons"* drawer (`GET /coupons/available`), per-user redemption limits, first-order-only rules, shop/vendor-funded coupons, BOGO, and free-delivery promotions. |
| **Delivery Partner Tipping** | Not implemented. | Pre-checkout and post-delivery tipping options (e.g., ₹20 / ₹30 / ₹50 / custom) routed 100% to the rider. |
| **Structured Delivery Instructions** | Single free-text `customerNotes` field on `Order`. | Contactless drop-off toggle, structured instructions (*leave at door*, *avoid calling*, *leave with security*), and saved address directions / voice notes. |
| **Scheduled Orders / Time Slots** | Immediate delivery only. | Pre-order / scheduled delivery time slots for later today or tomorrow. |
| **In-App Wallet & Instant Credits** | Not implemented. | Customer wallet balance for instant refunds, cashback, promotional credits, and split wallet + Razorpay checkout. |
| **Customer Membership & Referrals** | `Subscription` model is vendor-only. | Customer membership (Swiggy One / Zomato Gold equivalent for free delivery & extra discounts) and *"Refer & Earn"* referral program. |
| **Dynamic Fees & Customer Tax Invoices** | Static `baseDeliveryFee`, `perKmRate`, `packagingFee`, and flat tax calculation. | Surge/rain/peak-hour fees, small-cart fees, platform fee configuration, and downloadable PDF GST tax invoices per order. |
| **Order Modification Window** | Orders can only be cancelled. | Short post-placement window (e.g., 60 seconds) to add forgotten items or update delivery instructions before vendor prep starts. |

---

### 2.3 Vendor / Merchant App

| Feature | Current State in YourMart | Missing vs. Zomato / Swiggy |
| :--- | :--- | :--- |
| **Payouts, Settlements & Ledger** | Not implemented. | Bank account / IFSC onboarding, per-order commission & GST/TDS breakdown, weekly/daily settlement cycles, and downloadable payout statements. |
| **Business Analytics & Insights** | Basic counts on `DashboardScreen.tsx`. | Revenue charts (daily/weekly/monthly), top-selling items, peak order hours, cancellation/rejection rates, prep-time SLA tracking, and repeat customer metrics. |
| **Busy Mode & Prep Time Controls** | Binary `isOpen` toggle only. | Temporary *"Busy / Pause Orders"* (e.g., 15/30/60 min), dynamic prep-time adjustment during rush hours, and item-level *"Auto-snooze until tomorrow"*. |
| **Vendor-Created Offers & Sponsored Ads** | Admin-only platform coupons. | Vendor-funded shop discounts, combo deals, happy hours, and paid sponsored placements in search/home. |
| **Menu Scheduling** | Static catalogue visibility. | Time-based item/category availability (e.g., breakfast vs. evening menus). |
| **Review Management** | Not implemented. | View customer reviews/ratings and post public vendor replies. |
| **KOT / Thermal Printing & Staff Permissions** | `VendorDeliveryStaff` exists for own delivery riders only. | Bluetooth/thermal receipt & KOT printing, plus granular store staff roles (Manager, Cashier, Packer). |

---

### 2.4 Delivery Partner / Fleet

| Feature | Current State in YourMart | Missing vs. Zomato / Swiggy |
| :--- | :--- | :--- |
| **Automated Dispatch & Order Batching** | Drivers manually claim open deliveries from `JobsFeedScreen.tsx`. | Proximity-based auto-assignment with timed accept/reject countdown ring, automatic cascade/reassignment on timeout, and stacked/batched multi-order deliveries. |
| **Background GPS & Navigation** | Manual location update button in `ActiveTripScreen.tsx`. | Continuous background GPS tracking during active trips, one-tap Google/Apple Maps turn-by-turn navigation deep-link, and geofenced *"Arrived at Shop"* / *"Arrived at Customer"* triggers. |
| **Proof of Delivery (POD) Photos** | 6-digit handover OTP only. | Camera photo capture for contactless / leave-at-door deliveries. |
| **COD Cash Management (Floating Cash)** | COD collected manually with no cash ledger. | Cash-in-hand tracking per rider, floating cash limit (auto-pause COD jobs above threshold), and UPI deposit/settlement back to platform. |
| **Incentives, Heatmaps & Shift Slots** | Basic earnings summary (`GET /delivery/earnings`). | High-demand zone heatmaps, peak-hour/rain/daily target incentives, tip tracking, and shift/slot booking. |
| **Rider Payouts & Instant Cashout** | Not implemented. | Bank/UPI payout onboarding, weekly statements, and instant earnings withdrawal. |
| **Safety & SOS** | Not implemented. | In-trip SOS emergency button, emergency helpline, and accident/medical insurance status card. |

---

### 2.5 Admin & Platform Operations

| Feature | Current State in YourMart | Missing vs. Zomato / Swiggy |
| :--- | :--- | :--- |
| **Service Area Polygon Management** | `ServiceArea` table exists without PostGIS polygon columns or admin CRUD UI. | Interactive polygon/geofence drawing on a map to define, activate, and price serviceable zones. |
| **Live Operations Control Tower** | Tabular `/orders` and `/delivery` pages only. | Real-time map of active orders and online riders, SLA breach alerts (unaccepted/stuck/delayed orders), and manual rider reassignment. |
| **Support & Dispute Queue** | Not implemented. | Admin ticket queue to review customer issue photos, chat logs, and trigger partial/item-level refunds or wallet credits. |
| **Merchandising & Campaign CMS** | Not implemented. | Manage home banners, featured shops/collections, and segmented push notification campaigns. |
| **Financial Reconciliation & Tax Reports** | Basic payments list and refund trigger. | Automated vendor & rider settlement batches, COD reconciliation, and GST/TCS compliance exports. |

---

## 3. Recommended Implementation Roadmap

### Phase 1 — Pilot & Core Parity Essentials (Highest Impact)
1. **Live Map Tracking & Background Driver GPS** (connect `DeliveryTrackingEvent` + Socket.IO room updates to `OrderTrackingScreen.tsx`, plus turn-by-turn Maps deep-link in `ActiveTripScreen.tsx`).
2. **Ratings & Reviews** (wire up `Review` APIs + post-delivery rating modal + shop card ratings).
3. **Browseable Coupons & One-Tap Reorder** (`GET /coupons/available`, per-user usage limits, and reorder from `OrdersHistoryScreen.tsx`).
4. **Product Variants in Cart & Orders** (add `variantId` to `CartItem` and `OrderItem`, plus variant picker in `ProductDetailScreen.tsx`).
5. **Auto-Dispatch Engine & Rider Acceptance Timer** (BullMQ/Socket.IO proximity assignment with timeout cascade).
6. **Vendor & Rider Payout Ledger + COD Floating Cash Tracking**.

### Phase 2 — Trust, Support & Operational Scale
1. **In-App Help Center & Dispute Tickets** (item-level issue reporting, photo uploads, partial refunds, admin support queue).
2. **Masked Calling & In-App Chat** (customer ↔ rider ↔ vendor).
3. **Delivery Partner Tipping, Structured Delivery Instructions & POD Photos**.
4. **Vendor Analytics Dashboard, Busy Mode & Auto-Snooze**.
5. **Admin Service Area Polygons & Live Operations Map**.

### Phase 3 — Retention, Growth & Monetization
1. **Customer Wallet & Instant Refund Credits**.
2. **Customer Membership (Free Delivery Pass) & Referral Program**.
3. **Scheduled Orders / Time Slots & Multi-Order Batching**.
4. **Vendor-Funded Offers, Sponsored Ads & Home Merchandising CMS**.
5. **Surge/Rain Pricing, Heatmaps, Rider Incentives & Shift Booking**.
