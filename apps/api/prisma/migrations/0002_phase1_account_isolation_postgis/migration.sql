-- Phase 1: Multi-Account Identity Isolation, Settlement Guards, Notifications & PostGIS Spatial Indexing

-- Ensure PostGIS extension is enabled
CREATE EXTENSION IF NOT EXISTS "postgis";

-- Drop legacy single-column unique indexes on users and device_tokens
DROP INDEX IF EXISTS "users_phone_key";
DROP INDEX IF EXISTS "users_email_key";
DROP INDEX IF EXISTS "device_tokens_device_token_key";

-- Evolve refresh_tokens with account_type (backfilled from users.role) and device_id
ALTER TABLE "refresh_tokens"
  ADD COLUMN "account_type" "UserRole",
  ADD COLUMN "device_id" VARCHAR(128);

UPDATE "refresh_tokens" rt
SET "account_type" = u."role"
FROM "users" u
WHERE rt."user_id" = u."id"
  AND rt."account_type" IS NULL;

ALTER TABLE "refresh_tokens"
  ALTER COLUMN "account_type" SET DEFAULT 'CUSTOMER',
  ALTER COLUMN "account_type" SET NOT NULL;

-- Evolve device_tokens with account_type (backfilled from users.role)
ALTER TABLE "device_tokens"
  ADD COLUMN "account_type" "UserRole";

UPDATE "device_tokens" dt
SET "account_type" = u."role"
FROM "users" u
WHERE dt."user_id" = u."id"
  AND dt."account_type" IS NULL;

ALTER TABLE "device_tokens"
  ALTER COLUMN "account_type" SET DEFAULT 'CUSTOMER',
  ALTER COLUMN "account_type" SET NOT NULL;

-- Add atomic inventory settlement & reservation expiry timestamps to orders
ALTER TABLE "orders"
  ADD COLUMN "inventory_committed_at" TIMESTAMPTZ,
  ADD COLUMN "reservation_expires_at" TIMESTAMPTZ;

-- Add Razorpay refund reference ID to refunds
ALTER TABLE "refunds"
  ADD COLUMN "razorpay_refund_id" VARCHAR(100);

-- Create notifications table for persistent account-scoped alerts
CREATE TABLE "notifications" (
  "id" UUID NOT NULL,
  "user_id" UUID NOT NULL,
  "account_type" "UserRole" NOT NULL,
  "title" VARCHAR(255) NOT NULL,
  "body" TEXT NOT NULL,
  "type" VARCHAR(100) NOT NULL,
  "data" JSONB,
  "is_read" BOOLEAN NOT NULL DEFAULT false,
  "read_at" TIMESTAMPTZ,
  "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "notifications_pkey" PRIMARY KEY ("id")
);

-- Add PostGIS geography(Point, 4326) columns, backfills, and sync triggers on shops and delivery_partners
ALTER TABLE "shops"
  ADD COLUMN "location" geography(Point, 4326);

UPDATE "shops"
SET "location" = ST_SetSRID(ST_MakePoint("longitude"::double precision, "latitude"::double precision), 4326)::geography
WHERE "latitude" IS NOT NULL
  AND "longitude" IS NOT NULL;

CREATE OR REPLACE FUNCTION sync_shop_location()
RETURNS TRIGGER AS $$
BEGIN
  IF NEW.latitude IS NOT NULL AND NEW.longitude IS NOT NULL THEN
    NEW.location := ST_SetSRID(ST_MakePoint(NEW.longitude::double precision, NEW.latitude::double precision), 4326)::geography;
  ELSE
    NEW.location := NULL;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_shops_sync_location
BEFORE INSERT OR UPDATE OF latitude, longitude ON "shops"
FOR EACH ROW
EXECUTE FUNCTION sync_shop_location();

ALTER TABLE "delivery_partners"
  ADD COLUMN "location" geography(Point, 4326);

UPDATE "delivery_partners"
SET "location" = ST_SetSRID(ST_MakePoint("current_lng"::double precision, "current_lat"::double precision), 4326)::geography
WHERE "current_lat" IS NOT NULL
  AND "current_lng" IS NOT NULL;

CREATE OR REPLACE FUNCTION sync_delivery_partner_location()
RETURNS TRIGGER AS $$
BEGIN
  IF NEW.current_lat IS NOT NULL AND NEW.current_lng IS NOT NULL THEN
    NEW.location := ST_SetSRID(ST_MakePoint(NEW.current_lng::double precision, NEW.current_lat::double precision), 4326)::geography;
  ELSE
    NEW.location := NULL;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_delivery_partners_sync_location
BEFORE INSERT OR UPDATE OF current_lat, current_lng ON "delivery_partners"
FOR EACH ROW
EXECUTE FUNCTION sync_delivery_partner_location();

-- Create composite unique, B-tree, and PostGIS GIST indexes
CREATE INDEX "notifications_user_id_account_type_is_read_idx" ON "notifications"("user_id", "account_type", "is_read");
CREATE INDEX "users_phone_idx" ON "users"("phone");
CREATE UNIQUE INDEX "users_phone_role_key" ON "users"("phone", "role");
CREATE UNIQUE INDEX "users_email_role_key" ON "users"("email", "role");
CREATE INDEX "refresh_tokens_user_id_account_type_idx" ON "refresh_tokens"("user_id", "account_type");
CREATE INDEX "device_tokens_user_id_account_type_idx" ON "device_tokens"("user_id", "account_type");
CREATE UNIQUE INDEX "device_tokens_user_device_key" ON "device_tokens"("user_id", "device_token");
CREATE INDEX "shops_location_gix" ON "shops" USING GIST ("location");
CREATE UNIQUE INDEX "refunds_razorpay_refund_id_key" ON "refunds"("razorpay_refund_id");
CREATE INDEX "delivery_partners_location_gix" ON "delivery_partners" USING GIST ("location");

-- Add foreign key for notifications
ALTER TABLE "notifications"
  ADD CONSTRAINT "notifications_user_id_fkey"
  FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
