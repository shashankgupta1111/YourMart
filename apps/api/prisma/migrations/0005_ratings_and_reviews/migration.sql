-- AlterTable: shops
ALTER TABLE "shops"
ADD COLUMN "average_rating" DECIMAL(3,2) NOT NULL DEFAULT 0.00,
ADD COLUMN "rating_count" INTEGER NOT NULL DEFAULT 0;

-- AlterTable: shop_products
ALTER TABLE "shop_products"
ADD COLUMN "average_rating" DECIMAL(3,2) NOT NULL DEFAULT 0.00,
ADD COLUMN "rating_count" INTEGER NOT NULL DEFAULT 0;

-- AlterTable: delivery_partners
ALTER TABLE "delivery_partners"
ADD COLUMN "average_rating" DECIMAL(3,2) NOT NULL DEFAULT 0.00,
ADD COLUMN "rating_count" INTEGER NOT NULL DEFAULT 0;

-- AlterTable: reviews
ALTER TABLE "reviews"
ADD COLUMN "order_id" UUID,
ADD COLUMN "photo_urls" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
ADD COLUMN "vendor_reply" TEXT,
ADD COLUMN "vendor_replied_at" TIMESTAMPTZ,
ADD COLUMN "updated_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP;

CREATE UNIQUE INDEX "reviews_order_id_key" ON "reviews"("order_id");
CREATE INDEX "reviews_user_id_idx" ON "reviews"("user_id");

ALTER TABLE "reviews"
ADD CONSTRAINT "reviews_order_id_fkey" FOREIGN KEY ("order_id") REFERENCES "orders"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- CreateTable: item_reviews
CREATE TABLE "item_reviews" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "order_id" UUID NOT NULL,
    "order_item_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "shop_product_id" UUID NOT NULL,
    "rating" INTEGER NOT NULL DEFAULT 5,
    "comment" TEXT,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "item_reviews_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "item_reviews_order_item_id_key" ON "item_reviews"("order_item_id");
CREATE INDEX "item_reviews_shop_product_id_idx" ON "item_reviews"("shop_product_id");
CREATE INDEX "item_reviews_order_id_idx" ON "item_reviews"("order_id");
CREATE INDEX "item_reviews_user_id_idx" ON "item_reviews"("user_id");

ALTER TABLE "item_reviews"
ADD CONSTRAINT "item_reviews_order_id_fkey" FOREIGN KEY ("order_id") REFERENCES "orders"("id") ON DELETE CASCADE ON UPDATE CASCADE,
ADD CONSTRAINT "item_reviews_order_item_id_fkey" FOREIGN KEY ("order_item_id") REFERENCES "order_items"("id") ON DELETE CASCADE ON UPDATE CASCADE,
ADD CONSTRAINT "item_reviews_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE,
ADD CONSTRAINT "item_reviews_shop_product_id_fkey" FOREIGN KEY ("shop_product_id") REFERENCES "shop_products"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- CreateTable: delivery_partner_reviews
CREATE TABLE "delivery_partner_reviews" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "order_id" UUID NOT NULL,
    "delivery_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "partner_id" UUID NOT NULL,
    "rating" INTEGER NOT NULL DEFAULT 5,
    "tags" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
    "comment" TEXT,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "delivery_partner_reviews_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "delivery_partner_reviews_order_id_key" ON "delivery_partner_reviews"("order_id");
CREATE UNIQUE INDEX "delivery_partner_reviews_delivery_id_key" ON "delivery_partner_reviews"("delivery_id");
CREATE INDEX "delivery_partner_reviews_partner_id_idx" ON "delivery_partner_reviews"("partner_id");
CREATE INDEX "delivery_partner_reviews_user_id_idx" ON "delivery_partner_reviews"("user_id");

ALTER TABLE "delivery_partner_reviews"
ADD CONSTRAINT "delivery_partner_reviews_order_id_fkey" FOREIGN KEY ("order_id") REFERENCES "orders"("id") ON DELETE CASCADE ON UPDATE CASCADE,
ADD CONSTRAINT "delivery_partner_reviews_delivery_id_fkey" FOREIGN KEY ("delivery_id") REFERENCES "deliveries"("id") ON DELETE CASCADE ON UPDATE CASCADE,
ADD CONSTRAINT "delivery_partner_reviews_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE,
ADD CONSTRAINT "delivery_partner_reviews_partner_id_fkey" FOREIGN KEY ("partner_id") REFERENCES "delivery_partners"("id") ON DELETE CASCADE ON UPDATE CASCADE;
