CREATE TYPE "public"."human_action" AS ENUM('login', 'captcha', 'verification', 'other');--> statement-breakpoint
CREATE TYPE "public"."lead_run_mode" AS ENUM('quick', 'deep');--> statement-breakpoint
CREATE TYPE "public"."lead_source" AS ENUM('web', 'computer');--> statement-breakpoint
CREATE TYPE "public"."social_platform" AS ENUM('x', 'linkedin', 'instagram', 'reddit', 'facebook');--> statement-breakpoint
CREATE TYPE "public"."social_status" AS ENUM('not_connected', 'connecting', 'connected', 'expired');--> statement-breakpoint
ALTER TYPE "public"."lead_platform" ADD VALUE 'instagram';--> statement-breakpoint
ALTER TYPE "public"."lead_platform" ADD VALUE 'facebook';--> statement-breakpoint
CREATE TABLE "computers" (
	"id" serial PRIMARY KEY NOT NULL,
	"user_id" integer NOT NULL,
	"computer_id" text NOT NULL,
	"state" text DEFAULT 'creating' NOT NULL,
	"last_used_at" timestamp DEFAULT now() NOT NULL,
	"last_viewed_at" timestamp,
	CONSTRAINT "computers_user_id_unique" UNIQUE("user_id")
);
--> statement-breakpoint
CREATE TABLE "social_connections" (
	"id" serial PRIMARY KEY NOT NULL,
	"user_id" integer NOT NULL,
	"platform" "social_platform" NOT NULL,
	"status" "social_status" DEFAULT 'not_connected' NOT NULL,
	"account_handle" text,
	"last_verified_at" timestamp
);
--> statement-breakpoint
ALTER TABLE "lead_runs" ADD COLUMN "mode" "lead_run_mode" DEFAULT 'quick' NOT NULL;--> statement-breakpoint
ALTER TABLE "lead_runs" ADD COLUMN "needs_human" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "lead_runs" ADD COLUMN "human_reason" text;--> statement-breakpoint
ALTER TABLE "lead_runs" ADD COLUMN "human_action" "human_action";--> statement-breakpoint
ALTER TABLE "lead_runs" ADD COLUMN "computer_id" text;--> statement-breakpoint
ALTER TABLE "lead_runs" ADD COLUMN "turns" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "lead_runs" ADD COLUMN "stop_requested" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "lead_runs" ADD COLUMN "notice" text;--> statement-breakpoint
ALTER TABLE "leads" ADD COLUMN "source" "lead_source" DEFAULT 'web' NOT NULL;--> statement-breakpoint
ALTER TABLE "leads" ADD COLUMN "screenshot_note" text;--> statement-breakpoint
ALTER TABLE "computers" ADD CONSTRAINT "computers_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "social_connections" ADD CONSTRAINT "social_connections_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "social_connections_user_platform_unique" ON "social_connections" USING btree ("user_id","platform");