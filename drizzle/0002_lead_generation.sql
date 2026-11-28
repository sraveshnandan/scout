CREATE TYPE "public"."email_source" AS ENUM('post', 'website', 'hunter');--> statement-breakpoint
CREATE TYPE "public"."lead_platform" AS ENUM('reddit', 'hackernews', 'bluesky', 'github', 'x', 'linkedin', 'web');--> statement-breakpoint
CREATE TYPE "public"."lead_run_status" AS ENUM('queued', 'running', 'succeeded', 'failed');--> statement-breakpoint
CREATE TYPE "public"."lead_runner" AS ENUM('local', 'cloudhike');--> statement-breakpoint
CREATE TYPE "public"."lead_status" AS ENUM('new', 'contacted', 'replied', 'ignored');--> statement-breakpoint
CREATE TABLE "lead_runs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"business_id" uuid NOT NULL,
	"runner" "lead_runner" DEFAULT 'local' NOT NULL,
	"job_run_id" text,
	"status" "lead_run_status" DEFAULT 'queued' NOT NULL,
	"current_step" text,
	"thinking" text,
	"progress" integer DEFAULT 0 NOT NULL,
	"sources" text[] DEFAULT '{}'::text[] NOT NULL,
	"queries" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"leads_found" integer DEFAULT 0 NOT NULL,
	"hot_leads" integer DEFAULT 0 NOT NULL,
	"emails_found" integer DEFAULT 0 NOT NULL,
	"error" text,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"started_at" timestamp,
	"finished_at" timestamp
);
--> statement-breakpoint
CREATE TABLE "leads" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"business_id" uuid NOT NULL,
	"run_id" uuid,
	"platform" "lead_platform" NOT NULL,
	"person_name" text,
	"username" text,
	"profile_url" text,
	"role" text,
	"company" text,
	"company_domain" text,
	"location" text,
	"email" text,
	"email_source" "email_source",
	"email_confidence" integer,
	"post_url" text NOT NULL,
	"post_excerpt" text,
	"posted_at" timestamp,
	"intent_score" integer DEFAULT 0 NOT NULL,
	"fit_score" integer DEFAULT 0 NOT NULL,
	"score" integer DEFAULT 0 NOT NULL,
	"reason" text,
	"status" "lead_status" DEFAULT 'new' NOT NULL,
	"drafts" jsonb,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "lead_runs" ADD CONSTRAINT "lead_runs_business_id_businesses_id_fk" FOREIGN KEY ("business_id") REFERENCES "public"."businesses"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "leads" ADD CONSTRAINT "leads_business_id_businesses_id_fk" FOREIGN KEY ("business_id") REFERENCES "public"."businesses"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "leads" ADD CONSTRAINT "leads_run_id_lead_runs_id_fk" FOREIGN KEY ("run_id") REFERENCES "public"."lead_runs"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "lead_runs_business_created_idx" ON "lead_runs" USING btree ("business_id","created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "leads_business_post_url_unique" ON "leads" USING btree ("business_id","post_url");--> statement-breakpoint
CREATE INDEX "leads_business_created_idx" ON "leads" USING btree ("business_id","created_at");