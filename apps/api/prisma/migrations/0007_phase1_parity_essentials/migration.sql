-- Phase 1 Core Parity Essentials:
-- 1. Browseable coupons + per-user / total usage limits + redemptions
-- 2. Product variants on cart_items & order_items
-- 3. Auto-dispatch offer expiry & response tracking on delivery_assignments
-- 4. Vendor & rider payout ledger + COD floating cash ledger

CREATE TYPE "PayoutRecipientType" AS ENUM ('VENDOR', 'DELIVERY_PARTNER');
CREATE TYPE "PayoutStatus" AS ENUM ('PENDING', 'PROCESSING', 'PAID', 'FAILED');
CREATE TYPE "CodLedgerEntryType" AS ENUM ('COLLECTED', 'DEPOSITED', 'ADJUSTMENT');

-- Vendors commission rate
ALTER TABLE "vendors"
  ADD COLUMN IF NOT EXISTS "commission_rate_percent" DECIMAL(5, 2) NOT NULL DEFAULT 10.00;

-- Cart items & order items variant support
ALTER TABLE "cart_items"
  ADD COLUMN IF NOT EXISTS "variant_id" UUID;

ALTER TABLE "cart_items"
  DROP CONSTRAINT IF EXISTS "cart_items_cart_id_shop_product_id_key";

CREATE INDEX IF NOT EXISTS "cart_items_cart_id_shop_product_id_variant_id_idx"
  ON "cart_items" ("cart_id", "shop_product_id", "variant_id");

ALTER TABLE "cart_items"
  ADD CONSTRAINT "cart_items_variant_id_fkey"
  FOREIGN KEY ("variant_id") REFERENCES "product_variants"("id")
  ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "order_items"
  ADD COLUMN IF NOT EXISTS "variant_id" UUID,
  ADD COLUMN IF NOT EXISTS "variant_name" VARCHAR(100);

ALTER TABLE "order_items"
  ADD CONSTRAINT "order_items_variant_id_fkey"
  FOREIGN KEY ("variant_id") REFERENCES "product_variants"("id")
  ON DELETE SET NULL ON UPDATE CASCADE;

-- Delivery partners floating cash tracking
ALTER TABLE "delivery_partners"
  ADD COLUMN IF NOT EXISTS "floating_cash_balance" DECIMAL(12, 2) NOT NULL DEFAULT 0.00,
  ADD COLUMN IF NOT EXISTS "floating_cash_limit" DECIMAL(12, 2) NOT NULL DEFAULT 2500.00;

-- Delivery assignments auto-dispatch timer fields
ALTER TABLE "delivery_assignments"
  ADD COLUMN IF NOT EXISTS "expires_at" TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS "responded_at" TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS "rejection_reason" VARCHAR(255);

CREATE INDEX IF NOT EXISTS "delivery_assignments_delivery_id_status_idx"
  ON "delivery_assignments" ("delivery_id", "status");

CREATE INDEX IF NOT EXISTS "delivery_assignments_partner_id_status_idx"
  ON "delivery_assignments" ("partner_id", "status");

-- Coupons enhancements
ALTER TABLE "coupons"
  ADD COLUMN IF NOT EXISTS "description" VARCHAR(255),
  ADD COLUMN IF NOT EXISTS "max_uses_per_user" INTEGER,
  ADD COLUMN IF NOT EXISTS "total_max_uses" INTEGER,
  ADD COLUMN IF NOT EXISTS "first_order_only" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS "shop_id" UUID;

-- Coupon redemptions
CREATE TABLE IF NOT EXISTS "coupon_redemptions" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "coupon_id" UUID NOT NULL,
  "user_id" UUID NOT NULL,
  "order_id" UUID NOT NULL,
  "discount_amount" DECIMAL(12, 2) NOT NULL,
  "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "coupon_redemptions_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "coupon_redemptions_order_id_key" UNIQUE ("order_id"),
  CONSTRAINT "coupon_redemptions_coupon_id_fkey" FOREIGN KEY ("coupon_id") REFERENCES "coupons"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "coupon_redemptions_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "coupon_redemptions_order_id_fkey" FOREIGN KEY ("order_id") REFERENCES "orders"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX IF NOT EXISTS "coupon_redemptions_coupon_id_user_id_idx"
  ON "coupon_redemptions" ("coupon_id", "user_id");

-- Payout ledger entries
CREATE TABLE IF NOT EXISTS "payout_ledger_entries" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "recipient_type" "PayoutRecipientType" NOT NULL,
  "vendor_id" UUID,
  "partner_id" UUID,
  "order_id" UUID NOT NULL,
  "gross_amount" DECIMAL(12, 2) NOT NULL,
  "commission_amount" DECIMAL(12, 2) NOT NULL DEFAULT 0.00,
  "tax_withheld" DECIMAL(12, 2) NOT NULL DEFAULT 0.00,
  "net_payout" DECIMAL(12, 2) NOT NULL,
  "status" "PayoutStatus" NOT NULL DEFAULT 'PENDING',
  "settlement_ref" VARCHAR(100),
  "settled_at" TIMESTAMPTZ,
  "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "payout_ledger_entries_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "payout_ledger_entries_recipient_type_order_id_key" UNIQUE ("recipient_type", "order_id"),
  CONSTRAINT "payout_ledger_entries_vendor_id_fkey" FOREIGN KEY ("vendor_id") REFERENCES "vendors"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "payout_ledger_entries_partner_id_fkey" FOREIGN KEY ("partner_id") REFERENCES "delivery_partners"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "payout_ledger_entries_order_id_fkey" FOREIGN KEY ("order_id") REFERENCES "orders"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE INDEX IF NOT EXISTS "payout_ledger_entries_vendor_id_status_idx"
  ON "payout_ledger_entries" ("vendor_id", "status");

CREATE INDEX IF NOT EXISTS "payout_ledger_entries_partner_id_status_idx"
  ON "payout_ledger_entries" ("partner_id", "status");

-- Delivery COD floating cash ledger
CREATE TABLE IF NOT EXISTS "delivery_cod_ledger" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "partner_id" UUID NOT NULL,
  "order_id" UUID,
  "entry_type" "CodLedgerEntryType" NOT NULL,
  "amount" DECIMAL(12, 2) NOT NULL,
  "balance_after" DECIMAL(12, 2) NOT NULL,
  "reference" VARCHAR(150),
  "notes" VARCHAR(255),
  "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "delivery_cod_ledger_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "delivery_cod_ledger_partner_id_fkey" FOREIGN KEY ("partner_id") REFERENCES "delivery_partners"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "delivery_cod_ledger_order_id_fkey" FOREIGN KEY ("order_id") REFERENCES "orders"("id") ON DELETE SET NULL ON UPDATE CASCADE
);

CREATE INDEX IF NOT EXISTS "delivery_cod_ledger_partner_id_created_at_idx"
  ON "delivery_cod_ledger" ("partner_id", "created_at");
