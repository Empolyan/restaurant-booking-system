-- Lets a GiST index compare integers with "=".
CREATE EXTENSION IF NOT EXISTS btree_gist;--> statement-breakpoint
-- The guarantee against double bookings: active bookings on a table never overlap.
-- '[)' includes the start and excludes the end, so back-to-back bookings are fine.
ALTER TABLE "bookings" ADD CONSTRAINT "bookings_no_overlap" EXCLUDE USING gist (
	"table_id" WITH =,
	tstzrange("starts_at", "ends_at", '[)') WITH &&
) WHERE ("status" IN ('confirmed', 'seated'));
