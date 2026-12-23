CREATE TABLE "visitor_bookings" (
	"visitor" text NOT NULL,
	"made_at" timestamptz NOT NULL
);
--> statement-breakpoint
ALTER TABLE "bookings" ADD COLUMN "arrives_at" timestamptz;--> statement-breakpoint
ALTER TABLE "bookings" ADD COLUMN "leaves_at" timestamptz;--> statement-breakpoint
CREATE INDEX "visitor_bookings_visitor_index" ON "visitor_bookings" USING btree ("visitor");