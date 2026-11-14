# YourMart Pilot Launch & Merchant Onboarding Guide

## 1. Pilot Service Area Strategy
To ensure 100% SLA adherence and sub-30 minute hyperlocal delivery:
- **Primary Pilot Cluster**: Indiranagar / Koramangala, Bangalore (approx. 5 km service radius).
- **Target Merchant Count**: 10–15 curated pilot grocers across fresh produce, dairy, bakery, and daily staples.
- **Delivery Fleet**: 5–8 dedicated delivery partners on flexible shift rotations.

---

## 2. Step-by-Step Pilot Vendor Onboarding
```text
1. Merchant Self-Registration
   └── Vendor enters mobile number on Vendor App → receives 6-digit OTP.

2. Business Profile Submission
   ├── Legal Entity: Business Name, Trade Name, Entity Type (Sole Proprietorship, LLP, Pvt Ltd).
   ├── Tax Compliance: GSTIN (optional for exempt grocers) & FSSAI Registration Certificate.
   └── Bank Account / UPI VPA for settlement disbursals.

3. Document Verification (Admin Control Tower)
   ├── Super Admin navigates to Next.js Admin Panel at `/vendors`.
   ├── Inspects uploaded FSSAI & GST certificates.
   └── Clicks "Approve Vendor" (Automatically promotes UserRole to VENDOR).

4. Complimentary Pilot Subscription Grant
   ├── In Admin Console `/subscriptions`, click "Grant Complimentary".
   └── Select 60-day Growth Plan grant (Enables 1 shop, up to 500 products, YourMart Fleet access, and ₹0 billing).

5. Store & Catalogue Setup
   ├── Merchant enters shop location pin, delivery radius (5 km), and 7-day operating hours.
   ├── Imports master catalogue items or creates custom SKUs.
   └── Sets initial shelf inventory counts and toggles Store "OPEN".
```

---

## 3. Operational Drill: Order Lifecycle Walkthrough
```text
Customer App                          NestJS Backend                         Vendor App                          Courier App
     │                                      │                                     │                                   │
     ├── 1. Add items & checkout ──────────>│                                     │                                   │
     │      (Single-shop cart)              ├── 2. Atomically hold stock          │                                   │
     │                                      ├── 3. Broadcast order notification ─>│                                   │
     │                                      │                                     ├── 4. Clicks "Accept Order"        │
     │                                      │<── 5. Status: ACCEPTED ─────────────┤                                   │
     │                                      │                                     ├── 6. Packs & clicks "Ready"       │
     │                                      │<── 7. Status: READY_FOR_PICKUP ─────┤                                   │
     │                                      ├── 8. Broadcast to nearby fleet ────────────────────────────────────────>│
     │                                      │<── 9. Atomic Claim: ASSIGNED ───────────────────────────────────────────┤
     │                                      │                                                                         ├── 10. Collects package
     │                                      │<── 11. Status: OUT_FOR_DELIVERY ────────────────────────────────────────┤
     │                                      │                                                                         │
     │<── 12. Displays 6-digit OTP ─────────┤                                                                         │
     │        (e.g. 482910)                 │                                                                         ├── 13. Enters customer OTP
     │                                      │<── 14. Verifies OTP & completes ────────────────────────────────────────┤
     │<── 15. Status: DELIVERED ────────────┤
```

---

## 4. Key Performance Indicators (Pilot Phase)
- **Order Placement to Acceptance**: < 2 minutes.
- **Merchant Preparation Time**: < 10 minutes.
- **Dispatch to Doorstep Delivery**: < 20 minutes.
- **Stock Discrepancy Rate**: < 0.5% (guaranteed by atomic database reservation TTL).
