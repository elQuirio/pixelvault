ALTER TABLE "faces" ADD COLUMN "excluded" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "persons" ADD COLUMN "hidden" boolean DEFAULT false NOT NULL;