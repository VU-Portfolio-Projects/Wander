CREATE TABLE "trips" (
	"id" text PRIMARY KEY,
	"share_id" text NOT NULL UNIQUE,
	"data" jsonb NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"origin" text DEFAULT 'demo' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX "trips_updated_at_idx" ON "trips" ("updated_at");--> statement-breakpoint
CREATE INDEX "trips_created_at_idx" ON "trips" ("created_at");