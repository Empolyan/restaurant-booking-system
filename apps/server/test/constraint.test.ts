import { expect, test } from 'vitest'
import { seedTables } from '../src/db/setup.ts'
import { bookings, tables } from '../src/db/schema.ts'
import { row, setupApp } from './helpers.ts'

const { db } = setupApp()
const dinner = ['2027-03-10T19:00:00Z', '2027-03-10T20:30:00Z'] as const
const overlapping = ['2027-03-10T20:00:00Z', '2027-03-10T21:30:00Z'] as const

const overlapError = {
  cause: expect.objectContaining({ code: '23P01', constraint: 'bookings_no_overlap' }),
}

test('PostgreSQL rejects an overlapping booking on the same table', async () => {
  await db.insert(bookings).values(row(1, ...dinner))
  await expect(db.insert(bookings).values(row(1, ...overlapping))).rejects.toMatchObject(overlapError)
  await db.insert(bookings).values(row(2, ...overlapping))
})

test('a seated booking also blocks the table', async () => {
  await db.insert(bookings).values(row(1, ...dinner, { status: 'seated' }))
  await expect(db.insert(bookings).values(row(1, ...overlapping))).rejects.toMatchObject(overlapError)
})

test('PostgreSQL permits back-to-back bookings', async () => {
  await db.insert(bookings).values(row(1, ...dinner))
  await db.insert(bookings).values(row(1, dinner[1], '2027-03-10T22:00:00Z'))
})

test('PostgreSQL permits a booking over inactive ones', async () => {
  for (const status of ['cancelled', 'completed', 'no_show'] as const) {
    await db.insert(bookings).values(row(1, ...dinner, { status }))
  }
  await db.insert(bookings).values(row(1, ...overlapping))
})

test('PostgreSQL rejects an empty time range', async () => {
  await expect(db.insert(bookings).values(row(1, dinner[0], dinner[0]))).rejects.toMatchObject({
    cause: expect.objectContaining({ constraint: 'bookings_ends_after_start' }),
  })
})

test('seeding twice keeps 14 tables', async () => {
  await seedTables(db)
  expect(await db.$count(tables)).toBe(14)
})
