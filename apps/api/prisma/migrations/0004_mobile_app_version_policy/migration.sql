-- CreateTable
CREATE TABLE "mobile_app_version_policies" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "platform" VARCHAR(20) NOT NULL,
    "latest_version" VARCHAR(32) NOT NULL DEFAULT '1.0.0',
    "min_supported_version" VARCHAR(32) NOT NULL DEFAULT '1.0.0',
    "soft_update_enabled" BOOLEAN NOT NULL DEFAULT false,
    "force_update_enabled" BOOLEAN NOT NULL DEFAULT false,
    "store_url" VARCHAR(512),
    "update_title" VARCHAR(150),
    "update_message" TEXT,
    "updated_by_id" UUID,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "mobile_app_version_policies_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "mobile_app_version_policies_platform_key" ON "mobile_app_version_policies"("platform");
