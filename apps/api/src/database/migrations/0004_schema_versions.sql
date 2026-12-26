CREATE TYPE "public"."schema_version_reason" AS ENUM('saved', 'imported', 'applied', 'restored');--> statement-breakpoint
CREATE TABLE "schema_versions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"schema_id" uuid NOT NULL,
	"version" integer NOT NULL,
	"reason" "schema_version_reason" NOT NULL,
	"label" text NOT NULL,
	"database_key" text,
	"design" jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "schema_versions" ADD CONSTRAINT "schema_versions_schema_id_schemas_id_fk" FOREIGN KEY ("schema_id") REFERENCES "public"."schemas"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "schema_versions_schema_id_created_at_idx" ON "schema_versions" USING btree ("schema_id","created_at");