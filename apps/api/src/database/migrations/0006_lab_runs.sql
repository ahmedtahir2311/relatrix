CREATE TYPE "public"."lab_kind" AS ENUM('rehearsal', 'queries', 'tenants', 'live');--> statement-breakpoint
CREATE TYPE "public"."lab_status" AS ENUM('pending', 'running', 'completed', 'failed', 'cancelled');--> statement-breakpoint
CREATE TABLE "lab_runs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"schema_id" uuid,
	"schema_name" text NOT NULL,
	"kind" "lab_kind" NOT NULL,
	"status" "lab_status" DEFAULT 'pending' NOT NULL,
	"config" jsonb NOT NULL,
	"script" jsonb,
	"progress" jsonb DEFAULT '{"percent":0,"message":"Waiting"}'::jsonb NOT NULL,
	"report" jsonb,
	"error" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"finished_at" timestamp with time zone
);
--> statement-breakpoint
ALTER TABLE "lab_runs" ADD CONSTRAINT "lab_runs_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lab_runs" ADD CONSTRAINT "lab_runs_schema_id_schemas_id_fk" FOREIGN KEY ("schema_id") REFERENCES "public"."schemas"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "lab_runs_user_id_created_at_idx" ON "lab_runs" USING btree ("user_id","created_at");