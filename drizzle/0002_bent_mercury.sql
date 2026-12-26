ALTER TABLE "listing_interests" ADD COLUMN "proposed_quantity" numeric(14, 3);--> statement-breakpoint
ALTER TABLE "listing_interests" ADD COLUMN "proposed_by_site_id" bigint;--> statement-breakpoint
ALTER TABLE "listing_interests" ADD COLUMN "held_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "listing_interests" ADD COLUMN "held_by_site_id" bigint;--> statement-breakpoint
ALTER TABLE "listing_interests" ADD CONSTRAINT "listing_interests_proposed_by_site_id_sites_id_fk" FOREIGN KEY ("proposed_by_site_id") REFERENCES "public"."sites"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "listing_interests" ADD CONSTRAINT "listing_interests_held_by_site_id_sites_id_fk" FOREIGN KEY ("held_by_site_id") REFERENCES "public"."sites"("id") ON DELETE no action ON UPDATE no action;