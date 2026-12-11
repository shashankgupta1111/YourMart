-- Phase 9: Add Google OAuth identity support and Admin-managed Feature Flags

ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "google_id" VARCHAR(255);

CREATE UNIQUE INDEX IF NOT EXISTS "users_google_id_role_key"
  ON "users" ("google_id", "role");

CREATE TABLE IF NOT EXISTS "feature_flags" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "key" VARCHAR(100) NOT NULL,
  "name" VARCHAR(150) NOT NULL,
  "description" TEXT,
  "enabled" BOOLEAN NOT NULL DEFAULT false,
  "updated_by_id" UUID,
  "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "feature_flags_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "feature_flags_key_key"
  ON "feature_flags" ("key");
