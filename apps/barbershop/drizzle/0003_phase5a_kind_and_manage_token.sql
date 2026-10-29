CREATE TYPE "public"."calendar_block_kind" AS ENUM('block', 'time_off');--> statement-breakpoint
ALTER TABLE "appointment" ADD COLUMN "management_token_hash" text;--> statement-breakpoint
ALTER TABLE "calendar_block" ADD COLUMN "kind" "calendar_block_kind" DEFAULT 'block' NOT NULL;--> statement-breakpoint
UPDATE "calendar_block" SET "kind" = 'time_off' WHERE "title" = 'Time off' AND "staff_member_id" IS NOT NULL;--> statement-breakpoint
CREATE UNIQUE INDEX "appointment_management_token_hash" ON "appointment" USING btree ("management_token_hash");