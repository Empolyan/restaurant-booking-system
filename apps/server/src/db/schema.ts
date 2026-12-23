import { sql } from 'drizzle-orm'
import {
  boolean,
  check,
  customType,
  integer,
  pgEnum,
  pgTable,
  text,
} from 'drizzle-orm/pg-core'

const instant = customType<{ data: Temporal.Instant; driverData: string }>({
  dataType: () => 'timestamptz',
  toDriver: (value) => value.toString(),
  fromDriver: (value) => Temporal.Instant.from(value),
})

export const bookingStatus = pgEnum('booking_status', [
  'confirmed',
  'seated',
  'completed',
  'cancelled',
  'no_show',
])
export const locale = pgEnum('locale', ['pt', 'en'])

export const tables = pgTable('tables', {
  id: integer().primaryKey(),
  seats: integer().notNull(),
})

/**
 * Drizzle cannot express exclusion constraints, so `bookings_no_overlap`, which
 * keeps active bookings on a table apart, is in the second migration.
 */
export const bookings = pgTable(
  'bookings',
  {
    id: integer().primaryKey().generatedAlwaysAsIdentity(),
    code: text().notNull().unique(),
    /** Only bookings made on the site have a private link. */
    tokenHash: text('token_hash').unique(),
    tableId: integer('table_id')
      .notNull()
      .references(() => tables.id),
    startsAt: instant('starts_at').notNull(),
    endsAt: instant('ends_at').notNull(),
    partySize: integer('party_size').notNull(),
    status: bookingStatus().notNull().default('confirmed'),
    name: text().notNull(),
    /** Staff can leave these out, such as for people at the door. */
    email: text(),
    phone: text(),
    notes: text(),
    locale: locale().notNull(),
    /** The contact details come from the demo data, so anyone may see them. */
    invented: boolean().notNull().default(false),
    createdAt: instant('created_at').notNull().default(sql`now()`),
  },
  // An empty range overlaps nothing, so it would slip past the exclusion constraint.
  (table) => [check('bookings_ends_after_start', sql`${table.endsAt} > ${table.startsAt}`)],
)

export type Booking = typeof bookings.$inferSelect
