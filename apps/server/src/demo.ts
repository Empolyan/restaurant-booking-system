import { createHash } from 'node:crypto'
import { asc, eq, lt } from 'drizzle-orm'
import { saveDemoAccount } from './auth/accounts.ts'
import { overlaps } from './booking/availability.ts'
import { randomCode } from './booking/bookings.ts'
import { isClosed, slotsOn, toLocal, type Slot } from './booking/slots.ts'
import { config } from './config.ts'
import type { Database } from './db/client.ts'
import { bookings, sessions, tables, type Booking } from './db/schema.ts'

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
 * the demo account exists. Bookings of visitors stay, and invented ones that
 * would be in their way are left out. A day looks the same every time.
 */
export async function resetDemo(db: Database, now = Temporal.Now.instant()) {
  return db.transaction(async (tx) => {
    // In the order of every other write, first bookings and then tables, so that
    // nobody who is changing something ends up in a deadlock with this.
    const invented = eq(bookings.invented, true)
    await tx.select().from(bookings).where(invented).orderBy(asc(bookings.id)).for('update')
    const allTables = await tx
      .select()
      .from(tables)
      .orderBy(asc(tables.seats), asc(tables.id))
      .for('no key update')

    await tx.delete(bookings).where(invented)
    const created = await tx
      .insert(bookings)
      .values(inventBookings(allTables, now))
      .onConflictDoNothing()
      .returning({ id: bookings.id })

    await saveDemoAccount(tx)
    // Every visit to the demo leaves a session behind.
    await tx.delete(sessions).where(lt(sessions.expiresAt, new Date()))
    return created.length
  })
}

type Table = typeof tables.$inferSelect

function inventBookings(allTables: Table[], now: Temporal.Instant) {
  const today = toLocal(now).toPlainDate()
  return Array.from({ length: daysBack + 1 + daysAhead }, (_, i) =>
    today.add({ days: i - daysBack }),
  )
    .filter((day) => !isClosed(day))
    .flatMap((day) =>
      config.services.flatMap((service) => inventService(allTables, day, service, today, now)),
    )
}

function inventService(
  allTables: Table[],
  day: Temporal.PlainDate,
  { name: service, opens, closes }: (typeof config.services)[number],
  today: Temporal.PlainDate,
  now: Temporal.Instant,
) {
  const random = randomFrom(`${day} ${service}`)
  const numberBelow = (max: number) => Math.floor(random() * max)
  const pick = <T>(list: T[]) => list[numberBelow(list.length)] as T

  const isFarAhead = Temporal.PlainDate.compare(day, today.add({ days: 7 })) > 0
  const usual = usualBookings[day.dayOfWeek]?.[service] ?? 0
  const wanted = Math.round((usual + numberBelow(4)) * (isFarAhead ? 0.6 : 1))

  const made: (typeof bookings.$inferInsert)[] = []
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
      code: randomCode(numberBelow),
      tableId,
      startsAt: slot.startsAt,
      endsAt: slot.endsAt,
      partySize,
      status: statusAt(now, slot, random()),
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
  return made
}

/** Always the same numbers for the same seed. */
function randomFrom(seed: string) {
  let count = 0
  return () => {
    count += 1
    return createHash('sha256').update(`${seed} ${count}`).digest().readUInt32BE() / 2 ** 32
  }
}

function statusAt(
  now: Temporal.Instant,
  { startsAt, endsAt }: Slot,
  chance: number,
): Booking['status'] {
  if (chance < 0.06) return 'cancelled'
  if (Temporal.Instant.compare(now, startsAt) < 0) return 'confirmed'
  if (chance < 0.1) return 'no_show'
  return Temporal.Instant.compare(now, endsAt) < 0 ? 'seated' : 'completed'
}

const emailOf = (first: string, last: string) =>
  `${first}.${last}@example.com`.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '')
