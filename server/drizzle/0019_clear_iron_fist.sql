CREATE TABLE "video_frames" (
	"id" serial PRIMARY KEY NOT NULL,
	"item_id" integer NOT NULL,
	"frame_time" real NOT NULL,
	"frame_vector" vector(768) NOT NULL
);
--> statement-breakpoint
ALTER TABLE "items" ADD COLUMN "embedding_status" text;--> statement-breakpoint
ALTER TABLE "video_frames" ADD CONSTRAINT "video_frames_item_id_items_id_fk" FOREIGN KEY ("item_id") REFERENCES "public"."items"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "video_frames_item_id" ON "video_frames" USING btree ("item_id");

--> statement-breakpoint
UPDATE "items" SET "embedding_status" = 'pending' WHERE "item_type" = 'video';
