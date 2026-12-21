-- AlterTable
ALTER TABLE "feature_flags" ADD COLUMN IF NOT EXISTS "value" VARCHAR(255);
