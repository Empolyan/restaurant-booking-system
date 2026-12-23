import { createHash } from 'node:crypto'
import { asc, eq, lt, lte, or, sql } from 'drizzle-orm'
import { saveDemoAccount } from './auth/accounts.ts'
import { overlaps } from './booking/availability.ts'
import { randomCode } from './booking/bookings.ts'
import { isClosed, slotsOn, toLocal, type Slot } from './booking/slots.ts'
import { config } from './config.ts'
import type { Database } from './db/client.ts'
import {
  bookings,
  rateLimits,
  sessions,
  tables,
  visitorBookings,
  type Booking,
} from './db/schema.ts'
import { catchUp } from './demo-clock.ts'

const daysBack = 14
const daysAhead = 21

/** Bookings for lunch and dinner by ISO weekday, before chance adds a few. */
const usualBookings: Record<number, { lunch: number; dinner: number }> = {
  2: { lunch: 4, dinner: 6 },
  3: { lunch: 5, dinner: 7 },
  4: { lunch: 5, dinner: 9 },
  5: { lunch: 7, dinner: 14 },
  6: { lunch: 11, dinner: 17 },
  7: { lunch: 14, dinner: 9 },
}

// More entries make something more likely.
const partySizes = [1, 2, 2, 2, 2, 2, 2, 2, 3, 3, 3, 4, 4, 4, 4, 5, 6, 6, 7, 8]

// Surnames that mean "example" or "invented", so that nobody takes them for real people.
const portuguese = {
  locale: 'pt' as const,
  first: ['Ana', 'Beatriz', 'Carlos', 'Duarte', 'Filipa', 'Gonçalo', 'Inês', 'João', 'Marta'],
  last: ['Exemplo', 'Inventado', 'Fictício', 'Imaginário', 'Modelo'],
}
const foreign = [
  { first: ['Emma', 'James', 'Olivia', 'Thomas'], last: ['Example', 'Sample', 'Madeup'] },
  { first: ['Greta', 'Jonas', 'Lukas'], last: ['Beispiel', 'Muster'] },
  { first: ['Camille', 'Louis'], last: ['Exemple', 'Fictif'] },
  { first: ['Daan', 'Sanne'], last: ['Voorbeeld'] },
  { first: ['Lucía', 'Pablo'], last: ['Ejemplo'] },
].map((guests) => ({ locale: 'en' as const, ...guests }))

const notes = {
  pt: ['Alergia a marisco', 'Aniversário', 'Cadeira de bebé', 'Mesa sossegada', 'Sem glúten'],
  en: ['Allergic to nuts', 'Birthday', 'High chair', 'Quiet table, please', 'Vegetarian'],
}

/**
 * Replaces all invented bookings with new ones around today and makes sure that
 * the demo account exists. A day looks the same every time.
 *
 * With `visitorsToo`, the bookings and sessions of visitors go as well. Without it
 * they stay, and invented bookings that would be in their way are left out.
 */
export async function resetDemo(
  db: Database,
  now: Temporal.Instant,
  { visitorsToo }: { visitorsToo: boolean },
) {
  return db.transaction(async (tx) => {
    // Everyone else can still read but not write, so nothing can appear between two
    // steps. Locking the rows would miss a booking that is made at this moment, and
    // end in a deadlock with whoever changes it.
    await tx.execute(sql`lock table ${bookings} in exclusive mode`)
    const allTables = await tx.select().from(tables).orderBy(asc(tables.seats), asc(tables.id))

    await tx.delete(bookings).where(visitorsToo ? undefined : eq(bookings.invented, true))
    const created = await tx
      .insert(bookings)
      .values(inventBookings(allTables, now))
      .onConflictDoNothing()
      .returning({ id: bookings.id })

    const demoId = await saveDemoAccount(tx)
    // Every visit to the demo leaves a session behind.
    const isExpired = lt(sessions.expiresAt, new Date())
    await tx
      .delete(sessions)
      .where(visitorsToo ? or(isExpired, eq(sessions.userId, demoId)) : isExpired)

    const outdated = now.subtract({ hours: config.bookingLimit.hours })
    await tx.delete(rateLimits).where(lte(rateLimits.lastRequest, outdated.epochMilliseconds))
    await tx.delete(visitorBookings).where(lte(visitorBookings.madeAt, outdated))
    return created.length
  })
}

type Table = typeof tables.$inferSelect
type NewBooking = Omit<Booking, 'id' | 'tokenHash'>

function inventBookings(allTables: Table[], now: Temporal.Instant) {
  const today = toLocal(now).toPlainDate()
  return Array.from({ length: daysBack + 1 + daysAhead }, (_, i) =>
    today.add({ days: i - daysBack }),
  )
    .filter((day) => !isClosed(day))
    .flatMap((day) =>
      config.services.flatMap((service) =>
        catchUp(inventService(allTables, day, service, today), now),
      ),
    )
}

function inventService(
  allTables: Table[],
  day: Temporal.PlainDate,
  { name: service, opens, closes }: (typeof config.services)[number],
  today: Temporal.PlainDate,
) {
  const random = randomFrom(`${day} ${service}`)
  const numberBelow = (max: number) => Math.floor(random() * max)
  const pick = <T>(list: T[]) => list[numberBelow(list.length)] as T

  const isFarAhead = Temporal.PlainDate.compare(day, today.add({ days: 7 })) > 0
  const usual = usualBookings[day.dayOfWeek]?.[service] ?? 0
  const wanted = Math.round((usual + numberBelow(4)) * (isFarAhead ? 0.6 : 1))

  const made: NewBooking[] = []
  for (let i = 0; i < wanted; i++) {
    const partySize = pick(partySizes)
    const slots = slotsOn(day.toString(), partySize).filter(
      ({ time }) => time >= opens && time < closes,
    )
    // The middle of a service is the busiest.
    const slot = slots[Math.floor(((random() + random()) / 2) * slots.length)] as Slot
    const free = allTables.filter(
      ({ id, seats }) =>
        seats >= partySize &&
        !made.some(
          (other) =>
            other.tableId === id && other.status !== 'cancelled' && overlaps(other, slot),
        ),
    )
    if (!free[0]) continue
    const { id: tableId } = pick(free.filter(({ seats }) => seats === free[0]?.seats))

    const guests = random() < 0.5 ? portuguese : pick(foreign)
    const [first, last] = [pick(guests.first), pick(guests.last)]
    const latest = Temporal.PlainDate.compare(day, today) < 0 ? day : today
    made.push({
      invented: true,
      status: random() < 0.06 ? 'cancelled' : 'confirmed',
      arrivesAt: null,
      leavesAt: null,
      code: randomCode(numberBelow),
      tableId,
      startsAt: slot.startsAt,
      endsAt: slot.endsAt,
      partySize,
      name: `${first} ${last}`,
      // Some call instead of booking on the site.
      email: random() < 0.9 ? emailOf(first, last) : null,
      phone: `+351 900 000 0${String(numberBelow(100)).padStart(2, '0')}`,
      notes: random() < 0.3 ? pick(notes[guests.locale]) : null,
      locale: guests.locale,
      createdAt: latest
        .toZonedDateTime(config.timezone)
        .toInstant()
        .subtract({ minutes: numberBelow(14 * 24 * 60) }),
    })
  }

  const expected = made
    .sort((a, b) => Temporal.Instant.compare(a.startsAt, b.startsAt))
    .filter(({ status }) => status !== 'cancelled')
  for (const [i, booking] of expected.entries()) Object.assign(booking, planVisit(booking, i, random))
  return made
}

/**
 * When the guests come and go, in minutes from the planned time. Of every three
 * parties one is late and one stays longer. That is more than in real life, so that
 * at most times of a busy service a table or two need attention.
 */
function planVisit({ startsAt, endsAt }: Omit<Slot, 'time'>, i: number, random: () => number) {
  const after = (planned: Temporal.Instant, from: number, to: number) =>
    planned.add({ seconds: Math.round(60 * (from + random() * (to - from))) })

  // Nobody comes, and after a while someone notes that.
  if (i % 12 === 7) return { leavesAt: after(startsAt, 25, 35) }
  return {
    arrivesAt: i % 3 === 1 ? after(startsAt, 14, 22) : after(startsAt, -5, 8),
    leavesAt: i % 3 === 0 ? after(endsAt, 8, 40) : after(endsAt, -15, -2),
  }
}

/** Always the same numbers for the same seed. */
function randomFrom(seed: string) {
  let count = 0
  return () => {
    count += 1
    return createHash('sha256').update(`${seed} ${count}`).digest().readUInt32BE() / 2 ** 32
  }
}

const emailOf = (first: string, last: string) =>
  `${first}.${last}@example.com`.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '')
