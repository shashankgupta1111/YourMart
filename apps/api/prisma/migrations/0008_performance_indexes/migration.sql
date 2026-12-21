-- Performance Indexes: composite B-tree indexes for hot Customer, Vendor, Delivery & Admin queries

CREATE INDEX IF NOT EXISTS "notifications_user_id_account_type_created_at_idx"
  ON "notifications" ("user_id", "account_type", "created_at" DESC);

CREATE INDEX IF NOT EXISTS "vendors_verification_status_idx"
  ON "vendors" ("verification_status");

CREATE INDEX IF NOT EXISTS "shop_products_shop_id_is_active_idx"
  ON "shop_products" ("shop_id", "is_active");

CREATE INDEX IF NOT EXISTS "shop_products_product_id_idx"
  ON "shop_products" ("product_id");

CREATE INDEX IF NOT EXISTS "orders_user_id_created_at_idx"
  ON "orders" ("user_id", "created_at" DESC);

CREATE INDEX IF NOT EXISTS "orders_shop_id_status_created_at_idx"
  ON "orders" ("shop_id", "status", "created_at" DESC);

CREATE INDEX IF NOT EXISTS "orders_status_created_at_idx"
  ON "orders" ("status", "created_at" DESC);

CREATE INDEX IF NOT EXISTS "orders_created_at_idx"
  ON "orders" ("created_at" DESC);

CREATE INDEX IF NOT EXISTS "order_items_shop_product_id_idx"
  ON "order_items" ("shop_product_id");

CREATE INDEX IF NOT EXISTS "payments_status_created_at_idx"
  ON "payments" ("status", "created_at" DESC);

CREATE INDEX IF NOT EXISTS "delivery_partners_is_online_is_verified_idx"
  ON "delivery_partners" ("is_online", "is_verified");

CREATE INDEX IF NOT EXISTS "deliveries_status_created_at_idx"
  ON "deliveries" ("status", "created_at" DESC);

CREATE INDEX IF NOT EXISTS "delivery_tracking_events_delivery_id_created_at_idx"
  ON "delivery_tracking_events" ("delivery_id", "created_at" DESC);

CREATE INDEX IF NOT EXISTS "coupons_is_active_valid_from_valid_until_idx"
  ON "coupons" ("is_active", "valid_from", "valid_until");

CREATE INDEX IF NOT EXISTS "audit_logs_created_at_idx"
  ON "audit_logs" ("created_at" DESC);
