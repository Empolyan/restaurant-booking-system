import { createHmac } from 'node:crypto'
import { getIP } from 'better-auth/api'
import { and, eq, gt, sql } from 'drizzle-orm'
import type { Context } from 'hono'
import { config } from './config.ts'
import type { Database } from './db/client.ts'
import { visitorBookings } from './db/schema.ts'
import { ApiError } from './errors.ts'

/**
 * Stands for the address of a request, so that nothing has to store the address
 * itself. A hash without the secret would not do: there are few enough addresses to
 * try them all.
 *
 * Vercel sets `X-Forwarded-For` itself, so nobody can choose their address. An IPv6
 * connection has countless ones, and `getIP` keeps only the part they have in common.
 */
export function visitorOf(c: Context, secret: string) {
  const address = getIP(c.req.raw, {}) ?? 'unknown'
  return createHmac('sha256', secret).update(address).digest('hex')
}

/**
 * Books, unless this visitor has made too many bookings lately. Whatever `book`
 * refuses does not count. Without a visitor there is no limit.
 */
export function limitBookings<T>(
  db: Database,
  visitor: string | undefined,
  now: Temporal.Instant,
  book: (tx: Database) => Promise<T>,
) {
  if (visitor === undefined) return book(db)
  const { max, hours } = config.bookingLimit
  return db.transaction(async (tx) => {
    // One booking of each visitor at a time, or they would all count the same.
    await tx.execute(sql`select pg_advisory_xact_lock(hashtextextended(${visitor}, 0))`)
    const made = await tx.$count(
      visitorBookings,
      and(
        eq(visitorBookings.visitor, visitor),
        gt(visitorBookings.madeAt, now.subtract({ hours })),
      ),
    )
    if (made >= max) throw new ApiError('too_many_bookings')
    const booking = await book(tx)
    await tx.insert(visitorBookings).values({ visitor, madeAt: now })
    return booking
  })
}
