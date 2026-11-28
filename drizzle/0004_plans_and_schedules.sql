CREATE TYPE "public"."lead_run_trigger" AS ENUM('manual', 'schedule');--> statement-breakpoint
CREATE TYPE "public"."lead_schedule_frequency" AS ENUM('daily', 'weekdays', 'weekly');--> statement-breakpoint
CREATE TYPE "public"."lead_schedule_status" AS ENUM('started', 'skipped_quota', 'skipped_active', 'failed');--> statement-breakpoint
CREATE TYPE "public"."user_plan" AS ENUM('free', 'pro');--> statement-breakpoint
CREATE TABLE "lead_schedule_deliveries" (
	"id" text PRIMARY KEY NOT NULL,
	"schedule_id" uuid NOT NULL,
	"received_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "lead_schedules" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" integer NOT NULL,
	"business_id" uuid NOT NULL,
	"mode" "lead_run_mode" NOT NULL,
	"frequency" "lead_schedule_frequency" NOT NULL,
	"time_of_day" text NOT NULL,
	"day_of_week" integer,
	"timezone" text NOT NULL,
	"cron" text NOT NULL,
	"enabled" boolean DEFAULT true NOT NULL,
	"cloudhike_schedule_id" text,
	"last_run_at" timestamp,
	"last_run_id" uuid,
	"last_status" "lead_schedule_status",
	"last_message" text,
	"next_run_at" timestamp,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "lead_runs" ADD COLUMN "user_id" integer;--> statement-breakpoint
-- Preserve historic runs, including records for businesses that predate account ownership.
UPDATE "lead_runs" AS run
SET "user_id" = business."user_id"
FROM "businesses" AS business
WHERE run."business_id" = business."id" AND business."user_id" IS NOT NULL;
--> statement-breakpoint
ALTER TABLE "lead_runs" ADD COLUMN "trigger" "lead_run_trigger" DEFAULT 'manual' NOT NULL;--> statement-breakpoint
ALTER TABLE "lead_runs" ADD COLUMN "schedule_id" uuid;--> statement-breakpoint
ALTER TABLE "lead_runs" ADD COLUMN "lead_cap" integer;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "plan" "user_plan" DEFAULT 'free' NOT NULL;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "plan_updated_at" timestamp DEFAULT now() NOT NULL;--> statement-breakpoint
ALTER TABLE "lead_schedule_deliveries" ADD CONSTRAINT "lead_schedule_deliveries_schedule_id_lead_schedules_id_fk" FOREIGN KEY ("schedule_id") REFERENCES "public"."lead_schedules"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lead_schedules" ADD CONSTRAINT "lead_schedules_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lead_schedules" ADD CONSTRAINT "lead_schedules_business_id_businesses_id_fk" FOREIGN KEY ("business_id") REFERENCES "public"."businesses"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lead_schedules" ADD CONSTRAINT "lead_schedules_last_run_id_lead_runs_id_fk" FOREIGN KEY ("last_run_id") REFERENCES "public"."lead_runs"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "lead_schedule_deliveries_schedule_time_idx" ON "lead_schedule_deliveries" USING btree ("schedule_id","received_at");--> statement-breakpoint
CREATE UNIQUE INDEX "lead_schedules_business_cron_unique" ON "lead_schedules" USING btree ("business_id","cron");--> statement-breakpoint
CREATE INDEX "lead_schedules_user_idx" ON "lead_schedules" USING btree ("user_id");--> statement-breakpoint
ALTER TABLE "lead_runs" ADD CONSTRAINT "lead_runs_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lead_runs" ADD CONSTRAINT "lead_runs_schedule_id_lead_schedules_id_fk" FOREIGN KEY ("schedule_id") REFERENCES "public"."lead_schedules"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "lead_runs_user_created_idx" ON "lead_runs" USING btree ("user_id","created_at");