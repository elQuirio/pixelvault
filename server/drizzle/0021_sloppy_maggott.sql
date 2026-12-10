CREATE TABLE "faces" (
	"id" serial PRIMARY KEY NOT NULL,
	"face_uuid" uuid DEFAULT gen_random_uuid() NOT NULL,
	"item_id" integer NOT NULL,
	"frame_time" real,
	"bbox" real[] NOT NULL,
	"kps" real[] NOT NULL,
	"det_score" real NOT NULL,
	"face_embedding" vector(512) NOT NULL,
	"person_id" integer,
	CONSTRAINT "faces_face_uuid_unique" UNIQUE("face_uuid")
);
--> statement-breakpoint
CREATE TABLE "persons" (
	"id" serial PRIMARY KEY NOT NULL,
	"person_uuid" uuid DEFAULT gen_random_uuid() NOT NULL,
	"user_id" integer NOT NULL,
	"name" text,
	CONSTRAINT "persons_person_uuid_unique" UNIQUE("person_uuid")
);
--> statement-breakpoint
ALTER TABLE "items" ADD COLUMN "face_status" text;--> statement-breakpoint
ALTER TABLE "faces" ADD CONSTRAINT "faces_item_id_items_id_fk" FOREIGN KEY ("item_id") REFERENCES "public"."items"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "faces" ADD CONSTRAINT "faces_person_id_persons_id_fk" FOREIGN KEY ("person_id") REFERENCES "public"."persons"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "persons" ADD CONSTRAINT "persons_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "faces_item_id" ON "faces" USING btree ("item_id");--> statement-breakpoint
CREATE INDEX "faces_person_id" ON "faces" USING btree ("person_id");--> statement-breakpoint
CREATE INDEX "persons_user_id" ON "persons" USING btree ("user_id");

--> statement-breakpoint
UPDATE "items" SET "face_status" = 'pending' WHERE "item_type" IN ('image', 'video');
