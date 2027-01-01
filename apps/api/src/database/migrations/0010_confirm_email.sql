ALTER TABLE "users" ADD COLUMN "email_verified_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "pending_email" text;--> statement-breakpoint
-- Accounts from before this was asked keep everything they could do
UPDATE "users" SET "email_verified_at" = now();
