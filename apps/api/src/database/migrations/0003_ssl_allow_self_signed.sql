ALTER TABLE "db_connections" ADD COLUMN "ssl_allow_self_signed" boolean DEFAULT false NOT NULL;--> statement-breakpoint
-- PostgreSQL connections took any certificate until now: keep saved ones working
UPDATE "db_connections" SET "ssl_allow_self_signed" = true WHERE "ssl" AND "dialect" = 'postgresql';
