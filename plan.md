# YourMart — Complete Project Plan

**Document:** `plan.md`  
**Version:** 1.0  
**Product:** YourMart  
**Tagline:** Your Neighbourhood. Your Shops. YourMart.  
**Business model:** Hyperlocal, multi-vendor marketplace with vendor subscriptions

---

## 1. Product vision

YourMart is a hyperlocal marketplace connecting customers with nearby local businesses. Customers can discover shops, browse products, place orders, pay online or by cash where enabled, and receive deliveries or collect orders.

The platform supports all local vendor categories, including:

- Grocery and kirana stores
- Fruits and vegetables
- Restaurants and food outlets
- Bakeries and confectionery
- Medical stores, subject to applicable regulations
- Clothing and footwear
- Electronics and mobile accessories
- Stationery and books
- Dairy and daily needs
- Cosmetics and personal care
- Hardware and home supplies
- Other categories configurable by administrators

The first launch will cover one city or local service area. The architecture must support expansion to additional service areas and cities without redesigning the core system.

### 1.1 Finalized product decisions

| Decision | Selection |
|---|---|
| Vendor scope | All local vendor categories |
| Delivery | Vendor-managed and YourMart-managed |
| Mobile apps | Separate Customer, Vendor, and Delivery apps |
| Monetization | Vendor subscriptions |
| Initial launch | One city / local area |
| Backend | Node.js + NestJS + TypeScript |
| Database | PostgreSQL + Prisma |
| Cache and queues | Redis + BullMQ |
| Realtime | Socket.IO |
| Admin | Next.js + TypeScript |
| Mobile | React Native CLI + TypeScript |
| Payments | Razorpay |
| File storage | S3-compatible object storage |
| Deployment | Docker on a VPS initially |

## 2. Applications and users

YourMart consists of four primary applications and an optional vendor onboarding web flow.

### 2.1 Customer mobile application

Customers can:

- Register and log in using mobile OTP.
- Select a current or saved delivery address.
- Discover nearby shops and categories.
- Search for shops and products.
- View shop timings, distance, ratings, and delivery options.
- Browse products, variants, prices, and availability.
- Maintain separate carts for different shops.
- Preview checkout totals and delivery charges.
- Pay online or choose COD where supported.
- Track order status and delivery.
- View order history, save addresses, submit reviews, and contact support.

### 2.2 Vendor mobile application

Vendors can:

- Register their business and submit verification documents.
- Create and manage one or more shops, subject to plan limits.
- Choose a subscription plan and manage renewals.
- Configure shop information, hours, holidays, and delivery settings.
- Create products, variants, images, and category-specific attributes.
- Manage shop-specific prices and stock.
- Receive, accept, reject, and prepare orders.
- Choose vendor delivery or YourMart delivery when enabled.
- Manage their own delivery staff.
- View sales, order reports, and subscription status.

### 2.3 Delivery partner mobile application

YourMart delivery partners can:

- Register and submit documents.
- Complete admin verification.
- Set online/offline availability.
- Receive delivery requests.
- Accept or reject assignments.
- Navigate to the pickup and delivery locations.
- Confirm pickup and delivery.
- Complete delivery using a customer OTP where configured.
- View delivery history and earnings.

Vendor-managed delivery can use vendor delivery staff records and vendor-side status updates. A YourMart delivery partner should only access jobs assigned to them.

### 2.4 Admin web application

The Next.js admin panel provides:

- Platform dashboard and analytics.
- Customer, vendor, shop, and delivery partner management.
- Vendor document verification and approval.
- Dynamic vendor and product categories.
- Dynamic product attribute definitions.
- Subscription plans, billing records, and complimentary subscriptions.
- Orders, delivery assignments, cancellations, and refunds.
- Service areas and delivery zones.
- Banners, coupons, promotions, and app configuration.
- Support tickets, admin roles, permissions, and audit logs.

### 2.5 Vendor onboarding portal

A responsive web onboarding flow may be provided within the admin web application. It supports vendor registration, document upload, shop setup, and application status tracking. It must use the same backend APIs and validation rules as the vendor app.

---

## 3. Technology stack

### 3.1 Mobile applications

| Concern | Technology |
|---|---|
| Framework | React Native CLI |
| Language | TypeScript |
| Navigation | React Navigation |
| Server state | TanStack Query |
| Client state | Zustand |
| Forms | React Hook Form |
| Validation | Zod |
| Maps | Google Maps SDK |
| Push notifications | Firebase Cloud Messaging |
| Secure token storage | Keychain / Android Keystore-backed storage |

### 3.2 Backend

| Concern | Technology |
|---|---|
| Runtime | Node.js |
| Framework | NestJS |
| Language | TypeScript |
| API style | Versioned REST |
| Database | PostgreSQL |
| ORM | Prisma |
| Geospatial | PostGIS |
| Cache | Redis |
| Background jobs | BullMQ |
| Realtime | Socket.IO |
| Authentication | JWT access tokens + rotating refresh tokens |
| Validation | DTO validation / class-validator |
| Logging | Structured application logging |
| File storage | S3-compatible object storage |
| Payments | Razorpay |

### 3.3 Admin

- Next.js with TypeScript.
- Reusable responsive design system.
- TanStack Query for server data.
- React Hook Form and Zod for forms.
- Permission-aware navigation and page guards.
- Server-side pagination, filtering, and sorting.

### 3.4 Repository tooling

Use pnpm workspaces for the monorepo. Keep the native React Native projects independently buildable. Use ESLint, Prettier, TypeScript strict mode, automated tests, and CI checks.

---

## 4. Architecture principles

### 4.1 Modular monolith

Start with one NestJS backend application organized into independent business modules. Do not introduce microservices for the initial launch.

Benefits:

- Lower hosting and operational cost.
- Easier local development and debugging.
- Transactions across related business operations.
- Clear module boundaries for future extraction.
- One API contract shared by all clients.

### 4.2 High-level architecture

```text
Customer App ─┐
Vendor App ───┤
Delivery App ─┼── HTTPS REST API ── NestJS Modules
Admin Panel ──┘                         │
                                       ├── PostgreSQL + PostGIS
                                       ├── Redis + BullMQ
                                       ├── Socket.IO
                                       ├── Object Storage / CDN
                                       ├── Razorpay
                                       ├── Firebase Cloud Messaging
                                       └── Maps Provider
```

### 4.3 Monorepo structure

```text
yourmart/
├── apps/
│   ├── customer-app/
│   ├── vendor-app/
│   ├── delivery-app/
│   ├── admin-panel/
│   └── api/
├── packages/
│   ├── shared-types/
│   ├── api-client/
│   ├── validation/
│   ├── shared-constants/
│   ├── shared-utils/
│   └── ui-tokens/
├── infrastructure/
│   ├── docker/
│   ├── nginx/
│   └── deployment/
├── docs/
│   ├── plan.md
│   ├── architecture.md
│   ├── database-schema.md
│   ├── api-contracts.md
│   ├── security.md
│   └── development-roadmap.md
├── pnpm-workspace.yaml
├── package.json
└── README.md
```

---

## 5. Backend modules

| Module | Responsibilities | Release priority |
|---|---|---|
| Auth | OTP, sessions, JWT, refresh, logout | P0 |
| Users | Profiles, addresses, user status | P0 |
| Roles & Permissions | RBAC and permission checks | P0 |
| Locations | Service areas, coordinates, geospatial queries | P0 |
| Vendors | Registration, documents, approval | P0 |
| Shops | Profiles, timings, settings, status | P0 |
| Categories | Dynamic vendor and product categories | P0 |
| Products | Catalogue, images, variants | P0 |
| Inventory | Shop-specific stock and reservations | P0 |
| Search | Shop and product discovery | P1 |
| Cart | Shop-specific customer carts | P0 |
| Checkout | Price, tax, delivery and discount preview | P0 |
| Orders | Creation, status transitions, history | P0 |
| Payments | Payment intents, verification, refunds | P0 |
| Subscriptions | Plans, billing, renewals, limits | P0 |
| Delivery | Partner availability, assignments, tracking | P0 |
| Notifications | Push and in-app notifications | P1 |
| Coupons | Promotion and discount rules | P1 |
| Reviews | Shop and product reviews | P1 |
| Analytics | Vendor and platform reports | P1 |
| Support | Tickets and disputes | P2 |
| Audit | Administrative and sensitive action history | P1 |

P0 means required for the first usable release. P1 and P2 can follow the pilot if they do not block core workflows.

---

## 6. Vendor onboarding and shop management

### 6.1 Vendor onboarding flow

1. Vendor submits mobile number and verifies OTP.
2. Vendor enters owner and business information.
3. Vendor enters shop details and location.
4. Vendor uploads required business documents.
5. Vendor submits the application.
6. Admin reviews the application.
7. Admin approves or rejects it with a reason.
8. Approved vendor selects and pays for a subscription.
9. Vendor completes shop configuration.
10. Vendor adds products and inventory.
11. Shop becomes discoverable when all required checks pass.

Unapproved vendors must not publish shops or receive customer orders.

### 6.2 Dynamic vendor categories

Categories must be managed through the admin panel and API, not hardcoded in mobile apps.

Examples:

- Grocery
- Fruits and vegetables
- Medical
- Restaurant
- Bakery
- Clothing
- Electronics
- Stationery
- Dairy
- Cosmetics
- Hardware
- Home appliances

### 6.3 Dynamic product attributes

Use configurable category attribute definitions. Examples:

| Category | Example attributes |
|---|---|
| Grocery | Weight, unit, brand, expiry |
| Clothing | Size, colour, material |
| Electronics | Brand, model, warranty |
| Restaurant | Food type, preparation time |
| Bakery | Weight, flavour, customization |
| Medical | Manufacturer, prescription requirement |

Validate attribute values against the category definition. Do not create a separate product table for every category.

### 6.4 Shop configuration

Each shop supports:

- Name, logo, cover image, description.
- Vendor and category.
- Address, latitude, longitude.
- Operating hours and holidays.
- Minimum order amount.
- Delivery radius and delivery zones.
- Delivery charge and free-delivery threshold.
- Preparation time.
- Vendor delivery enabled/disabled.
- YourMart delivery enabled/disabled.
- Open, closed, paused, and verification statuses.

A shop can pause new orders without deleting its catalogue or historical records.

---

## 7. Delivery architecture

YourMart supports two delivery methods.

### 7.1 Vendor-managed delivery

1. Customer places an order.
2. Vendor accepts and prepares it.
3. Vendor assigns an authorized delivery staff member or records its own delivery process.
4. Vendor-side staff updates pickup and delivery status.
5. Customer receives status updates.
6. Delivery is completed, optionally with OTP confirmation.

### 7.2 YourMart-managed delivery

1. Customer chooses YourMart delivery.
2. Vendor accepts and prepares the order.
3. Delivery module identifies eligible partners.
4. Eligible partners receive a delivery request.
5. One partner accepts the assignment atomically.
6. Partner picks up the order.
7. Partner navigates to the customer.
8. Customer OTP confirms delivery where enabled.
9. Delivery is completed.

### 7.3 Assignment rules

Initial assignment logic:

- Partner must be approved, active, and online.
- Partner must be inside the supported service area.
- Partner must be within the delivery distance limit.
- Rank eligible partners by distance and current workload.
- Notify a limited group of eligible partners.
- Use an atomic database operation so only one partner can accept.
- Reassign or escalate if no partner accepts within the configured timeout.

Do not expose customer location or contact details to unassigned partners.

### 7.4 Order lifecycle

```text
PENDING
  ├── REJECTED
  ├── CANCELLED
  └── ACCEPTED
        └── PREPARING
              └── READY_FOR_PICKUP
                    └── ASSIGNED
                          └── PICKED_UP
                                └── OUT_FOR_DELIVERY
                                      └── DELIVERED
```

The backend must enforce allowed state transitions. Not every delivery method uses the same assignment states, so model the order lifecycle and delivery lifecycle separately where necessary.

---

## 8. Subscription-based monetization

YourMart earns revenue from vendor subscriptions, not a per-order marketplace commission in the initial business model.

### 8.1 Illustrative subscription plans

These prices are initial hypotheses and must be configurable by administrators.

| Plan | Illustrative price | Example limits/features |
|---|---:|---|
| Starter | ₹299/month | 1 shop, up to 100 products, basic orders and reports |
| Growth | ₹599/month | 1 shop, up to 500 products, both delivery modes, offers and enhanced reports |
| Business | ₹999/month | Up to 5 shops, fair-use product limit, staff accounts, advanced analytics and promotions |

Support monthly and annual billing. Plan prices, feature limits, trial periods, grace periods, and eligibility must be configurable.

### 8.2 Subscription features

- Trial periods.
- Monthly and annual plans.
- Plan upgrades and downgrades.
- Renewal and expiry.
- Grace periods.
- Failed payment handling.
- Cancellation.
- Refund records.
- Subscription invoices.
- Admin-issued complimentary subscriptions.
- Feature and resource limits.

### 8.3 Expiry behavior

Subscription expiry must never delete vendor data, products, or historical orders.

Possible configurable restrictions:

- Prevent new product creation.
- Prevent new orders or temporarily hide the shop.
- Retain historical orders and reports according to policy.
- Keep billing and renewal access available.
- Allow already accepted orders to be fulfilled.
- Notify the vendor before and after expiry.

### 8.4 Payment safety

- Create payment orders on the backend.
- Verify payment signatures on the backend.
- Process signed webhooks.
- Store webhook event IDs and enforce idempotency.
- Reconcile payment amount, currency, and reference.
- Never trust a client-side success screen as proof of payment.

---

## 9. Database design

Use PostgreSQL with Prisma and PostGIS. Use UUID primary keys, foreign keys, appropriate unique constraints, indexes, UTC timestamps, and decimal monetary values.

### 9.1 Core entities

| Table | Key fields / purpose |
|---|---|
| users | id, name, phone, email, status |
| roles | id, name |
| permissions | id, key, description |
| user_roles | user_id, role_id |
| role_permissions | role_id, permission_id |
| addresses | id, user_id, address fields, location |
| service_areas | id, name, boundary, status |
| vendors | id, user_id, business_name, verification_status |
| vendor_documents | id, vendor_id, document_type, file_url, status |
| vendor_categories | id, name, slug, status |
| category_attributes | id, category_id, key, type, rules |
| shops | id, vendor_id, category_id, name, location, status |
| shop_hours | id, shop_id, day, open_time, close_time |
| shop_delivery_settings | id, shop_id, delivery mode and fee settings |
| product_categories | id, name, parent_id, status |
| products | id, name, description, brand |
| shop_products | id, shop_id, product_id, price, status |
| product_variants | id, shop_product_id, sku, attributes |
| inventory | id, shop_product_id, quantity, reserved_quantity |
| carts | id, user_id, shop_id |
| cart_items | id, cart_id, shop_product_id, quantity |
| orders | id, user_id, shop_id, order_number, status, totals |
| order_items | id, order_id, product snapshot, price, quantity |
| order_status_history | id, order_id, status, actor, timestamp |
| payments | id, order_id, provider, transaction_id, status |
| refunds | id, payment_id, amount, reason, status |
| deliveries | id, order_id, delivery_type, status, partner_id |
| delivery_partners | id, user_id, availability_status |
| vendor_delivery_staff | id, vendor_id, user_id, status |
| delivery_assignments | id, delivery_id, partner_id, status |
| delivery_tracking_events | id, delivery_id, location, timestamp |
| subscription_plans | id, name, price, billing_cycle, limits |
| subscriptions | id, vendor_id, plan_id, status, start_at, end_at |
| subscription_payments | id, subscription_id, amount, payment_status |
| subscription_invoices | id, subscription_id, invoice_number, file_url |
| payment_webhook_events | id, provider, event_id, processed_at |
| coupons | id, code, discount_type, discount_value |
| reviews | id, user_id, shop_id, rating, comment |
| notifications | id, user_id, title, body, read_at |
| device_tokens | id, user_id, device_token, platform |
| support_tickets | id, user_id, order_id, status, subject |
| audit_logs | id, actor_id, action, entity_type, entity_id |
| platform_settings | id, key, value |

### 9.2 Important data-model decisions

**Product identity versus shop listing:** A product is a reusable catalogue identity. A `shop_products` record is a particular shop's offer, price, availability, and listing. Different shops can sell the same product at different prices.

**Inventory:** Inventory belongs to the shop listing or its variant. Use atomic updates and transactions to prevent overselling.

**Multi-shop carts:** Maintain one cart per shop. A customer checking out items from multiple shops receives separate shop orders. Each order has independent fulfillment, delivery fee, cancellation, and tracking.

**Order snapshots:** Store product name, SKU, variant, unit price, tax details, and quantity on order items. Historical orders must not change when a catalogue listing changes.

**Money:** Use PostgreSQL `DECIMAL` / Prisma `Decimal`, never floating-point values for currency.

**Geospatial:** Use PostGIS geometry/geography and spatial indexes for nearby shops and delivery zones.

**Financial records:** Keep payment, refund, subscription, and settlement records auditable. Do not silently overwrite financial history.

---

## 10. API architecture

Base URL: `/api/v1`

All list endpoints should support server-side pagination, filtering, and sorting. Validate all inputs and enforce authorization and resource ownership in the backend.

### 10.1 Authentication

```http
POST   /auth/send-otp
POST   /auth/verify-otp
POST   /auth/refresh
POST   /auth/logout
GET    /auth/me
```

### 10.2 Customer and discovery

```http
GET    /customer/home
GET    /customer/shops/nearby
GET    /customer/shops/:shopId
GET    /customer/shops/:shopId/products
GET    /customer/products/:productId
GET    /customer/search
GET    /customer/addresses
POST   /customer/addresses
PUT    /customer/addresses/:id
DELETE /customer/addresses/:id
```

### 10.3 Cart and checkout

```http
GET    /cart
POST   /cart/items
PUT    /cart/items/:id
DELETE /cart/items/:id
POST   /checkout/preview
POST   /checkout/create-order
```

### 10.4 Vendor

```http
POST   /vendor/register
GET    /vendor/profile
PUT    /vendor/profile
POST   /vendor/shops
GET    /vendor/shops
PUT    /vendor/shops/:id
POST   /vendor/products
GET    /vendor/products
PUT    /vendor/products/:id
DELETE /vendor/products/:id
GET    /vendor/orders
GET    /vendor/orders/:id
POST   /vendor/orders/:id/accept
POST   /vendor/orders/:id/reject
POST   /vendor/orders/:id/ready
GET    /vendor/inventory
PUT    /vendor/inventory/:id
GET    /vendor/analytics
```

### 10.5 Delivery

```http
POST   /delivery/availability
GET    /delivery/jobs
POST   /delivery/jobs/:id/accept
POST   /delivery/jobs/:id/reject
POST   /delivery/jobs/:id/picked-up
POST   /delivery/jobs/:id/delivered
POST   /delivery/jobs/:id/location
GET    /delivery/earnings
```

### 10.6 Subscription

```http
GET    /subscriptions/plans
GET    /subscriptions/current
POST   /subscriptions/checkout
POST   /subscriptions/verify
POST   /subscriptions/cancel
GET    /subscriptions/invoices
```

### 10.7 Admin

```http
GET    /admin/dashboard
GET    /admin/vendors
POST   /admin/vendors/:id/approve
POST   /admin/vendors/:id/reject
GET    /admin/shops
GET    /admin/orders
GET    /admin/users
POST   /admin/categories
PUT    /admin/categories/:id
POST   /admin/subscription-plans
PUT    /admin/subscription-plans/:id
GET    /admin/reports
GET    /admin/audit-logs
```

Example pagination:

```http
GET /api/v1/admin/vendors?page=1&limit=20&status=PENDING
```

Use a consistent response envelope and documented error codes. Generate or maintain an OpenAPI specification so all clients use stable API contracts.

---

## 11. Mobile application architecture

### 11.1 Shared client structure

Each React Native application should use a feature-oriented structure:

```text
src/
├── navigation/
├── screens/
├── components/
├── features/
├── hooks/
├── services/
├── store/
├── theme/
├── localization/
├── utils/
└── types/
```

Use shared packages for API contracts, API client, validation schemas, constants, utilities, and design tokens. Do not share app-specific navigation or screens where their workflows differ.

### 11.2 Customer screens

1. Splash and onboarding
2. Language selection
3. Login and OTP
4. Location permission and selection
5. Home
6. Categories
7. Nearby shops
8. Shop details
9. Product listing
10. Product details
11. Search
12. Cart
13. Checkout
14. Payment
15. Order confirmation
16. Order tracking
17. Order history
18. Wishlist
19. Notifications
20. Profile and saved addresses
21. Help and support

### 11.3 Vendor screens

1. Login
2. Registration
3. Document verification
4. Subscription selection
5. Dashboard
6. Shop management
7. Product catalogue
8. Add/edit product
9. Variants and category attributes
10. Inventory
11. Orders and order details
12. Preparation status
13. Delivery selection
14. Vendor delivery staff
15. Offers
16. Sales reports
17. Subscription and invoices
18. Notifications
19. Settings

### 11.4 Delivery screens

1. Login and registration
2. Document verification
3. Online/offline toggle
4. Available delivery requests
5. Delivery details
6. Pickup navigation
7. Pickup confirmation
8. Customer navigation
9. Delivery OTP
10. Delivery history
11. Earnings
12. Profile and settings

---

## 12. Admin panel

### 12.1 Admin roles

| Role | Scope |
|---|---|
| Super Admin | Full platform control |
| Operations Admin | Shops, orders, vendors |
| Vendor Manager | Vendor verification |
| Delivery Manager | Delivery partners and assignments |
| Finance Admin | Subscriptions, payments, refunds |
| Support Admin | Complaints and disputes |
| Content Admin | Banners, categories, promotions |

Use permission-based authorization, not role-name checks alone. Every privileged operation must be audited.

### 12.2 Dashboard metrics

- Total customers.
- Registered vendors.
- Active shops.
- Pending vendor approvals.
- Active and expiring subscriptions.
- Orders today.
- Completed deliveries.
- Payment volume.
- Subscription revenue.
- Delivery complaints and support tickets.

### 12.3 Dynamic configuration

Administrators should manage:

- Vendor and product categories.
- Category-specific product attributes.
- Subscription plans and limits.
- Vendor verification requirements.
- Service areas and delivery zones.
- Delivery methods and charges.
- Minimum order amounts.
- App banners and promotions.
- Tax and invoice configuration.
- Cancellation and refund policies.
- Notification templates.
- Supported languages.
- Feature availability.

Mobile applications should fetch business configuration from the backend rather than requiring a release for every configuration change. Changes to native capabilities may still require an app update.

---

## 13. UI/UX design system

### 13.1 Visual direction

Use a premium, modern, approachable marketplace design.

| Element | Direction |
|---|---|
| Primary colour | Emerald green |
| Secondary | Dark charcoal |
| Background | Off-white |
| Cards | White |
| Success | Green |
| Warning | Amber |
| Error | Red |
| Typography | Inter or platform-native equivalent |
| Card radius | 12–18 px |
| Navigation | Bottom tabs on mobile |
| Icons | Lucide or Material Symbols |

### 13.2 Quality requirements

- Consistent spacing, typography, and component tokens.
- Accessible touch targets and contrast.
- Skeleton loading states.
- Useful empty states.
- Error and retry states.
- Offline awareness.
- Pull-to-refresh.
- Safe optimistic updates.
- Smooth but restrained transitions.
- Light and dark theme support.
- Hindi and English localization.
- Responsive admin layouts.

---

## 14. Security and compliance

### 14.1 Authentication and authorization

- OTP verification with expiry, attempt limits, and resend rate limits.
- Short-lived access tokens.
- Rotating refresh tokens with revocation.
- Secure mobile token storage.
- Device/session management.
- Backend role and permission checks.
- Resource ownership validation on every relevant request.

### 14.2 Data isolation

- Vendors can access only their own authorized shops, products, inventory, and orders.
- Customers can access only their own carts, addresses, and orders.
- Delivery partners can access only assigned deliveries and the minimum required customer information.
- Vendor staff permissions must be scoped to their vendor.
- Admin permissions must be least-privilege and audited.

### 14.3 Payment security

- Verify Razorpay signatures and webhooks.
- Use idempotency for payment and webhook processing.
- Validate server-calculated amounts.
- Do not store card details.
- Maintain immutable payment and refund records.
- Reconcile payment references and amounts.

### 14.4 Infrastructure security

- HTTPS everywhere.
- Secrets outside source control.
- Database and Redis network restrictions.
- Request rate limiting.
- Input and file validation.
- Safe file upload policies and malware scanning where appropriate.
- Structured logs without sensitive data.
- Automated database backups.
- Restore testing.
- Dependency and container scanning.

### 14.5 India-specific review

Before public launch, obtain appropriate professional review for marketplace operations, GST and invoicing, consumer protection, applicable data protection requirements, payment and vendor settlement flows, and category-specific licenses. Food and medical vendors require additional category-specific verification and controls.

---

## 15. Realtime events and notifications

Use Socket.IO for live in-app updates and Firebase Cloud Messaging for push notifications.

| Event | Recipient |
|---|---|
| New order | Vendor |
| Order accepted/rejected | Customer |
| Order ready | Customer / delivery partner |
| Delivery assigned | Delivery partner |
| Order picked up | Customer |
| Order delivered | Customer |
| Subscription expiring | Vendor |
| Subscription renewed | Vendor |
| Payment failed | Relevant account holder |
| Vendor approved/rejected | Vendor |

Push notifications are not the source of truth. The backend order, delivery, and subscription records remain authoritative. Clients should refresh state after receiving an event or notification.

---

## 16. Performance and scalability

| Area | Strategy |
|---|---|
| Nearby shops | PostGIS and spatial indexes |
| Product search | PostgreSQL initially; dedicated search later if needed |
| Caching | Redis with explicit invalidation |
| Product images | Object storage and CDN |
| API lists | Pagination and server-side filtering |
| Background work | BullMQ |
| Orders | Transactions and idempotency |
| Inventory | Atomic stock reservation |
| Realtime | Socket.IO with authenticated rooms |
| Monitoring | Structured logs, metrics, error tracking |
| Backups | Automated off-host PostgreSQL backups |

Start with a modest VPS and a modular monolith. Avoid premature microservices, Kubernetes, and expensive infrastructure before actual demand requires them.

---

## 17. Development roadmap

Recommended sequence:

| Phase | Deliverables | Priority |
|---|---|---|
| 0 | Requirements, architecture, design tokens | Foundation |
| 1 | Monorepo, Docker, NestJS, PostgreSQL, Redis | P0 |
| 2 | Authentication and permissions | P0 |
| 3 | Vendor onboarding and verification | P0 |
| 4 | Shop and category management | P0 |
| 5 | Products, variants, inventory | P0 |
| 6 | Customer discovery and search | P0 |
| 7 | Cart, checkout, and orders | P0 |
| 8 | Subscription billing | P0 |
| 9 | Vendor order management | P0 |
| 10 | Delivery app and assignment | P0 |
| 11 | Admin dashboard | P0 |
| 12 | Notifications and tracking | P1 |
| 13 | Coupons, reviews, analytics | P1 |
| 14 | Security, QA, performance | P0 |
| 15 | Pilot launch | P0 |

### 17.1 Indicative schedule

For a small experienced team, a first pilot may take approximately 18 weeks:

| Workstream | Indicative time |
|---|---|
| Foundation and backend | Weeks 1–3 |
| Vendor and product management | Weeks 4–6 |
| Customer marketplace | Weeks 7–9 |
| Orders, subscriptions, payments | Weeks 10–12 |
| Delivery and admin | Weeks 13–15 |
| Testing and pilot launch | Weeks 16–18 |

This is a planning estimate, not a guarantee. A solo developer should expect a longer schedule.

---

## 18. End-to-end acceptance workflows

### Workflow A — Vendor onboarding

Vendor registration → OTP verification → Business details → Document upload → Admin approval → Subscription payment → Shop setup → Add products → Publish shop.

### Workflow B — Customer shopping

Location selection → Shop discovery → Shop selection → Add products → Checkout → Payment or COD → Vendor acceptance → Preparation → Delivery → Customer confirmation.

### Workflow C — Subscription

Plan selection → Backend payment order → Payment → Verified webhook → Subscription activation → Feature access → Renewal reminder → Renewal or expiry restrictions.

### Workflow D — YourMart delivery

Order ready → Eligible partner search → Assignment → Pickup → Navigation → Customer OTP where enabled → Delivery complete.

### Workflow E — Vendor delivery

Order ready → Vendor assigns delivery staff → Pickup → Delivery status update → Customer confirmation.

All five workflows must be tested end to end before the pilot launch.

---

## 19. Pilot launch strategy

### Stage 1 — Initial pilot

- Select one local service area.
- Onboard approximately 10–20 vendors.
- Prioritize grocery, fruits and vegetables, bakery, and daily needs.
- Begin with vendor-managed delivery where practical.
- Introduce a small YourMart delivery operation.
- Test real customer orders with a limited group.
- Track vendor activation, order completion, cancellations, delivery time, and customer feedback.

### Stage 2 — Local expansion

- Increase vendor onboarding.
- Add more categories.
- Improve search and discovery.
- Add promotions and vendor analytics.
- Improve delivery assignment and operational tools.

### Stage 3 — Geographic expansion

- Add service areas and cities.
- Configure delivery zones.
- Introduce regional operations teams.
- Add scoped admin permissions.
- Monitor capacity and performance before scaling infrastructure.

---

## 20. Indicative infrastructure budget

Planning estimates for a small pilot; actual costs depend on provider, usage, region, and configuration.

| Infrastructure | Indicative monthly cost |
|---|---:|
| Small VPS for API | ₹800–₹1,500 |
| PostgreSQL | Self-hosted initially |
| Redis | Self-hosted initially |
| Storage and CDN | ₹200–₹600 |
| Domain | Approximately ₹100–₹150 equivalent |
| Monitoring and backups | ₹200–₹500 |
| Maps and OTP | Usage-dependent |
| Payment gateway | Transaction-based |

**Indicative infrastructure total: ₹1,300–₹2,750/month**, excluding developer costs, SMS/OTP, maps, taxes, payment charges, and delivery operations. These are not provider quotations.

For a low-budget pilot, use one VPS with Docker, PostgreSQL, and Redis, but store backups separately from the VPS and test restoration.

---

## 21. Coding-agent master instructions

The coding agent acts as the lead software architect and senior engineer for YourMart.

### Non-negotiable engineering rules

1. Use modular monolith architecture.
2. Keep controllers thin; business logic belongs in services/domain modules.
3. Use DTO validation and centralized exception handling.
4. Use transactions for critical operations.
5. Enforce role-based permissions and resource ownership on the backend.
6. Implement pagination, filtering, and sorting server-side.
7. Do not hardcode categories, plans, delivery fees, or business policies.
8. Validate environment variables and keep secrets outside source control.
9. Never trust client-side payment success.
10. Build reusable, accessible mobile components.
11. Implement loading, empty, error, offline, and success states.
12. Add tests for critical business operations.
13. Document APIs and architectural decisions.
14. Avoid unnecessary dependencies and overengineering.
15. Do not use mock data in production workflows.
16. Do not claim an incomplete feature is implemented.
17. Preserve working code when making changes.
18. Keep all applications compatible with shared API contracts.
19. Do not introduce microservices without an approved architectural decision.
20. Follow the roadmap one phase at a time.

### Required agent workflow

Before each phase:

- Inspect the repository and existing dependencies.
- Read project documentation.
- Identify reusable code.
- Review affected modules and contracts.
- Produce a concise implementation plan.
- Identify risks and dependencies.

During implementation:

- Implement only the approved phase.
- Keep code modular and typed.
- Add migrations where needed.
- Add unit and integration tests.
- Run lint, type checks, and tests.
- Update documentation and environment examples.

At completion, report:

- Files and modules changed.
- Features completed.
- Tests executed and results.
- Migrations added.
- Known limitations.
- Remaining tasks.
- Manual configuration required.

Do not silently skip failing checks or mark incomplete work as complete.

---

## 22. Phase-specific coding-agent prompts

Use these prompts one at a time. Do not ask the agent to generate the entire platform in one pass.

### Prompt 0 — Project architect and engineering rules

You are the lead software architect and senior full-stack engineer responsible for YourMart, a production-ready hyperlocal multi-vendor marketplace.

Read this `plan.md` completely. Inspect the existing repository before making changes. Confirm the finalized architecture, identify conflicts with the current repository, and prepare a phased implementation plan.

Do not implement every module at once. Do not change the approved stack or major architecture without explaining the reason and obtaining approval. Follow the engineering rules in Section 21.

### Prompt 1 — Initialize monorepo and infrastructure

Initialize the YourMart monorepo using pnpm workspaces.

Create:
- apps/customer-app
- apps/vendor-app
- apps/delivery-app
- apps/admin-panel
- apps/api
- packages/shared-types
- packages/api-client
- packages/validation
- packages/shared-constants
- packages/shared-utils
- packages/ui-tokens
- infrastructure
- docs

Configure TypeScript, ESLint, Prettier, NestJS, PostgreSQL, Prisma, Redis, Docker Compose, environment validation, health checks, structured logging, and database migration commands.

Create setup documentation and environment examples. Do not implement business modules yet. Ensure each application can be developed independently and shared packages resolve correctly.

### Prompt 2 — Authentication and authorization

Implement the YourMart authentication and authorization system using NestJS, PostgreSQL, and Prisma.

Support Customer, Vendor, Delivery Partner, Super Admin, Operations Admin, Vendor Manager, Delivery Manager, Finance Admin, Support Admin, and Content Admin.

Implement mobile OTP authentication, OTP expiry and resend limits, JWT access tokens, rotating refresh tokens, session and device management, logout and revocation, RBAC, fine-grained permissions, protected routes, ownership checks, rate limiting, and audit logging.

Users must never assign themselves privileged roles. Add tests for expired tokens, refresh rotation, unauthorized access, and cross-vendor data access.

### Prompt 3 — Vendor and shop management

Implement vendor registration, owner and business information, document uploads, admin verification, approval/rejection, multiple shops, dynamic categories, shop locations, operating hours, holidays, delivery configuration, minimum order settings, open/closed status, and vendor staff.

Create Prisma models, migrations, APIs, DTOs, validation, and tests. Unapproved vendors cannot publish shops. Enforce shop limits using subscription entitlements. Keep business rules configurable through admin APIs.

### Prompt 4 — Dynamic catalogue and inventory

Implement dynamic vendor and product categories, category-specific attributes, product creation/editing, images, variants, SKUs, shop-specific listings, pricing, inventory, low-stock alerts, availability, search/filtering, and bulk import.

A reusable product identity may be listed by multiple shops, but each shop controls its own price, availability, variants, and inventory. Implement atomic inventory reservation and release operations. Add pagination, server-side filters, migrations, APIs, and tests.

### Prompt 5 — Customer application

Build the YourMart Customer application using React Native CLI and TypeScript.

Implement splash, onboarding, language selection, OTP login, location selection, home, categories, nearby shops, shop details, product listing/details, search, cart, checkout, payment, order confirmation/tracking/history, wishlist, notifications, profile, addresses, and support.

Use React Navigation, Zustand, TanStack Query, React Hook Form, and Zod. Support Hindi and English, real API integration, location-based discovery, one cart per shop, online payment and COD where enabled, and push notifications.

Create reusable components and complete loading, empty, error, and offline states. Do not use hardcoded production catalogue data.

### Prompt 6 — Vendor application

Build the YourMart Vendor React Native CLI application.

Implement authentication, onboarding, verification, subscription selection, dashboard, shop management, catalogue, add/edit products, variants, inventory, orders, order preparation, delivery selection, vendor delivery staff, offers, sales reports, subscription/invoices, notifications, and settings.

Enforce shop ownership. Support multiple shops according to plan limits and category-specific product fields. Integrate real backend APIs. Do not rely on local state for permanent business records.

### Prompt 7 — Subscription and payment system

Implement the complete subscription and billing system with configurable Starter, Growth, and Business plans.

Support monthly/annual billing, trials, upgrades, downgrades, renewals, expiry, grace periods, failed payments, cancellation, invoices, complimentary admin subscriptions, and plan feature limits.

Integrate Razorpay. Create payment orders on the backend, verify signatures, process signed webhooks idempotently, maintain payment/subscription history, and enforce plan limits on the backend. Do not delete vendor data when subscriptions expire. Existing accepted orders must remain fulfillable.

Test success, failure, duplicate webhooks, renewals, expiry, and upgrades.

### Prompt 8 — Orders, checkout, and payments

Implement one cart per shop and multi-shop checkout that creates independent shop orders.

Implement price, inventory, delivery fee, discount and tax validation; stock reservation; online payments; COD; order confirmation; cancellation; refunds; order history; and status history.

Store historical product and price snapshots. Use transactions and idempotency. Enforce a validated order state machine and strict customer/vendor ownership. Test concurrent purchases, stock shortages, payment failures, cancellations, and duplicate requests.

### Prompt 9 — Delivery application and assignment

Build the delivery partner application and backend module.

Support partner registration, document verification, availability, requests, assignment, accept/reject, pickup, navigation, location updates, OTP delivery confirmation, history, and earnings.

Support vendor-managed and YourMart-managed delivery. For YourMart delivery, find eligible partners based on approval, availability, zone, distance, and workload. Ensure only one partner can accept an assignment using an atomic operation. Implement reassignment and escalation when no partner accepts.

Use Socket.IO and FCM. Enforce delivery state transitions and protect customer details.

### Prompt 10 — Admin dashboard

Build the YourMart Super Admin dashboard using Next.js and TypeScript.

Implement dashboard analytics, users, vendors, verification, shops, categories, product attributes, orders, delivery partners, assignments, plans, subscriptions, payments, refunds, banners, coupons, service areas, platform settings, support tickets, audit logs, and admin roles/permissions.

Use real backend APIs, permission-aware pages, server-side pagination/filtering/sorting, charts, exports where appropriate, confirmation dialogs, and complete loading/error states. Do not hardcode business records or analytics.

### Prompt 11 — Testing, security, and production deployment

Perform a production-readiness review covering authentication, authorization, data isolation, payments, subscriptions, inventory concurrency, order transitions, file uploads, rate limiting, database indexes, Redis, notifications, logging, backups, and recovery.

Run unit, integration, API, mobile, end-to-end, webhook, authorization, and performance tests.

Prepare Docker deployment, PostgreSQL, Redis, Nginx, HTTPS, secrets, automated backups, monitoring, CI/CD, Android release builds, and iOS release builds.

Produce security and performance reports, deployment documentation, and unresolved production blockers. Do not declare production readiness until critical tests pass.

---

## 23. Final launch checklist

### Foundation

- [x] Create monorepo.
- [x] Configure NestJS.
- [x] Configure PostgreSQL and Prisma.
- [x] Configure Redis and BullMQ.
- [x] Create shared packages.
- [x] Configure Docker and CI.

### Backend

- [x] Authentication and permissions.
- [x] Vendor onboarding.
- [x] Shop management.
- [x] Dynamic categories and attributes.
- [x] Products and inventory.
- [x] Cart and checkout.
- [x] Orders and payments.
- [x] Subscriptions.
- [x] Delivery management.
- [x] Notifications and audit logs.

### Mobile applications

- [x] Customer app.
- [x] Vendor app.
- [x] Delivery app.
- [x] Shared UI tokens and API client.
- [x] Push notifications.
- [x] Hindi and English localization.
- [ ] Real-device testing (Requires physical test device hardware).

### Admin and launch

- [x] Next.js admin panel.
- [x] Vendor verification.
- [x] Subscription management.
- [x] Analytics and reports.
- [x] Security audit.
- [x] Automated tests.
- [x] Backup and restore script (`infrastructure/scripts/backup-restore.sh`).
- [x] Production deployment documentation.
- [x] Pilot vendor onboarding guide (`docs/pilot-launch-guide.md`).
- [ ] Pilot launch and feedback review (Operational go-live milestone).

---

## 24. Final architectural recommendations

1. Maintain one central backend and database for all applications.
2. Make categories, product attributes, plans, delivery rules, and business policies configurable.
3. Enforce subscriptions and permissions on the backend.
4. Split multi-shop checkouts into independent shop orders.
5. Start with a modular monolith.
6. Prioritize vendor self-service onboarding because vendor activation is essential to marketplace growth.
7. Launch in one local service area, validate real transactions, and expand only after operations are stable.

**First milestone:** Complete the monorepo, working NestJS API, PostgreSQL/Prisma migrations, Redis connection, authentication, vendor registration, and admin vendor approval. Build the mobile applications against stable API contracts after this foundation is working.
