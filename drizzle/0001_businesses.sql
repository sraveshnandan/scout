CREATE TYPE "public"."business_status" AS ENUM('pending', 'scanning', 'ready', 'failed');--> statement-breakpoint
CREATE TYPE "public"."product_type" AS ENUM('SaaS', 'ecommerce', 'agency', 'app', 'other');--> statement-breakpoint
CREATE TABLE "businesses" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" integer,
	"status" "business_status" DEFAULT 'pending' NOT NULL,
	"name" text NOT NULL,
	"website" text NOT NULL,
	"description" text,
	"tagline" text,
	"summary" text,
	"industry" text,
	"product_type" "product_type",
	"features" text[] DEFAULT '{}'::text[] NOT NULL,
	"pricing" jsonb,
	"target_audience" text[] DEFAULT '{}'::text[] NOT NULL,
	"ideal_customer_profile" jsonb,
	"keywords" text[] DEFAULT '{}'::text[] NOT NULL,
	"competitors" text[] DEFAULT '{}'::text[] NOT NULL,
	"social_links" jsonb,
	"logo_url" text,
	"raw_pages" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"error" text,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "businesses" ADD CONSTRAINT "businesses_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "businesses_user_website_unique" ON "businesses" USING btree ("user_id","website");