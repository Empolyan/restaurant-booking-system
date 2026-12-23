import { sql } from 'drizzle-orm'
import {
  bigint,
  boolean,
  check,
  customType,
  index,
  integer,
  pgEnum,
  pgTable,
  text,
  timestamp,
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
    /**
     * When the guests of an invented booking come and go, until someone touches the
     * booking. With only `leavesAt` nobody comes, and that is when someone notes it.
     */
    arrivesAt: instant('arrives_at'),
    leavesAt: instant('leaves_at'),
    createdAt: instant('created_at').notNull().default(sql`now()`),
  },
  // An empty range overlaps nothing, so it would slip past the exclusion constraint.
  (table) => [check('bookings_ends_after_start', sql`${table.endsAt} > ${table.startsAt}`)],
)

export type Booking = typeof bookings.$inferSelect

/**
 * One row for each new booking of the last day, to limit how many one visitor makes.
 * `visitor` stands for an address that cannot be read from it.
 */
export const visitorBookings = pgTable(
  'visitor_bookings',
  { visitor: text().notNull(), madeAt: instant('made_at').notNull() },
  (table) => [index().on(table.visitor)],
)

export const userRole = pgEnum('user_role', ['staff', 'demo'])

// The tables of better-auth. It finds columns by these property names.
const createdAt = timestamp('created_at', { withTimezone: true }).notNull().defaultNow()
const updatedAt = timestamp('updated_at', { withTimezone: true }).notNull().defaultNow()

export const users = pgTable('users', {
  id: text().primaryKey(),
  name: text().notNull(),
  email: text().notNull().unique(),
  emailVerified: boolean('email_verified').notNull().default(false),
  image: text(),
  role: userRole().notNull(),
  createdAt,
  updatedAt,
})

const userId = () =>
  text('user_id')
    .notNull()
    .references(() => users.id, { onDelete: 'cascade' })

export const sessions = pgTable(
  'sessions',
  {
    id: text().primaryKey(),
    token: text().notNull().unique(),
    userId: userId(),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    ipAddress: text('ip_address'),
    userAgent: text('user_agent'),
    createdAt,
    updatedAt,
  },
  (table) => [index().on(table.userId)],
)

export const accounts = pgTable(
  'accounts',
  {
    id: text().primaryKey(),
    userId: userId(),
    accountId: text('account_id').notNull(),
    providerId: text('provider_id').notNull(),
    /** A hash. */
    password: text(),
    accessToken: text('access_token'),
    refreshToken: text('refresh_token'),
    idToken: text('id_token'),
    accessTokenExpiresAt: timestamp('access_token_expires_at', { withTimezone: true }),
    refreshTokenExpiresAt: timestamp('refresh_token_expires_at', { withTimezone: true }),
    scope: text(),
    createdAt,
    updatedAt,
  },
  (table) => [index().on(table.userId)],
)

export const verifications = pgTable(
  'verifications',
  {
    id: text().primaryKey(),
    identifier: text().notNull(),
    value: text().notNull(),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    createdAt,
    updatedAt,
  },
  (table) => [index().on(table.identifier)],
)

export const rateLimits = pgTable('rate_limits', {
  id: text().primaryKey(),
  key: text().notNull().unique(),
  count: integer().notNull(),
  lastRequest: bigint('last_request', { mode: 'number' }).notNull(),
})
