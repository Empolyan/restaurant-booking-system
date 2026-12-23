import { describe, expect, it } from 'vitest'
import type { Rules } from '../lib/restaurant'
import type { Booking, Day } from './api'
import { situationOf, startTimes, tableState } from './service'
import { minutesOf, timeOf } from './time'

const rules = {
  slotMinutes: 30,
  durations: [
    { maxPartySize: 4, minutes: 90 },
    { maxPartySize: 8, minutes: 120 },
  ],
} as Rules
const shortest = 90
const [pair, round] = [
  { id: 1, seats: 2 },
  { id: 7, seats: 4 },
]

let ids = 0
function booking(status: Booking['status'], from: string, to: string, tableId = 1) {
  ids += 1
  return { id: ids, status, tableId, start: minutesOf(from), end: minutesOf(to) } as Booking
}

const dayWith = (...bookings: Booking[]) =>
  ({
    services: [{ name: 'dinner', opens: minutesOf('19:00'), closes: minutesOf('23:00') }],
    tables: [round, pair],
    bookings,
  }) as unknown as Day

describe('situationOf', () => {
  it('calls guests late only after a while', () => {
    const expected = booking('confirmed', '20:00', '21:30')
    expect(situationOf(expected, minutesOf('20:09'))).toBe('confirmed')
    expect(situationOf(expected, minutesOf('20:10'))).toBe('late')
  })

  it('says when guests stay past their time, the end excluded', () => {
    const seated = booking('seated', '20:00', '21:30')
    expect(situationOf(seated, minutesOf('21:29'))).toBe('seated')
    expect(situationOf(seated, minutesOf('21:30'))).toBe('over')
  })

  it('never asks for attention on a day that has not begun', () => {
    expect(situationOf(booking('confirmed', '20:00', '21:30'), -Infinity)).toBe('confirmed')
  })
})

describe('tableState', () => {
  const stateOf = (day: Day, now: string, at?: string) =>
    tableState(pair, day, shortest, minutesOf(now), at === undefined ? undefined : minutesOf(at))

  it('is free while the shortest stay fits before the next booking', () => {
    const next = booking('confirmed', '21:30', '23:00')
    expect(stateOf(dayWith(next), '20:00')).toEqual({ kind: 'free', next })
    expect(stateOf(dayWith(next), '20:01')).toEqual({ kind: 'held', booking: next })
  })

  it('is taken now by who really sits there, however late it is', () => {
    const seated = booking('seated', '19:00', '20:30')
    expect(stateOf(dayWith(seated), '20:00').kind).toBe('seated')
    expect(stateOf(dayWith(seated, booking('confirmed', '20:30', '22:00')), '20:40')).toEqual({
      kind: 'over',
      booking: seated,
      others: [],
    })
  })

  it('shows both parties when a second one already sits there', () => {
    const [first, second] = [booking('seated', '19:00', '20:30'), booking('seated', '20:30', '22:00')]
    expect(stateOf(dayWith(first, second), '20:40')).toEqual({
      kind: 'over',
      booking: first,
      others: [second],
    })
  })

  it('waits for guests who are late', () => {
    expect(stateOf(dayWith(booking('confirmed', '20:00', '21:30')), '20:15').kind).toBe('late')
  })

  it('stops waiting when the time of the booking is over', () => {
    const forgotten = booking('confirmed', '19:00', '20:30')
    expect(stateOf(dayWith(forgotten), '20:29').kind).toBe('late')
    expect(stateOf(dayWith(forgotten), '20:30')).toEqual({ kind: 'free', next: undefined })
  })

  it('goes by the plan at another moment', () => {
    const day = dayWith(booking('confirmed', '20:00', '21:30'), booking('cancelled', '21:30', '23:00'))
    expect(stateOf(day, '19:00', '20:00').kind).toBe('taken')
    expect(stateOf(day, '19:00', '21:29').kind).toBe('taken')
    expect(stateOf(day, '19:00', '21:30')).toEqual({ kind: 'free', next: undefined })
  })
})

describe('startTimes', () => {
  const startsFor = (day: Day, partySize: number, now: number, moving?: Booking) =>
    startTimes(day, rules, partySize, now, moving).map(
      ({ time, tables }) => `${timeOf(time)} ${tables.map(({ id }) => id).join('+') || 'full'}`,
    )

  it('ends by closing time, and larger parties stay longer', () => {
    expect(startsFor(dayWith(), 2, -Infinity).at(-1)).toBe('21:30 1+7')
    expect(startsFor(dayWith(), 5, -Infinity).at(-1)).toBe('21:00 full')
  })

  it('leaves out tables that are too small or taken, but not the full times', () => {
    const day = dayWith(booking('confirmed', '20:00', '21:30', 7))
    expect(startsFor(day, 4, -Infinity)).toEqual([
      '19:00 full',
      '19:30 full',
      '20:00 full',
      '20:30 full',
      '21:00 full',
      '21:30 7',
    ])
  })

  it('still offers the slot that is running, for people at the door', () => {
    expect(startsFor(dayWith(), 2, minutesOf('20:29'))[0]).toBe('20:00 1+7')
    expect(startsFor(dayWith(), 2, minutesOf('20:30'))[0]).toBe('20:30 1+7')
    expect(startsFor(dayWith(), 2, Infinity)).toEqual([])
  })

  it('does not give away a table where people still sit', () => {
    const day = dayWith(booking('seated', '19:00', '20:30'))
    expect(startsFor(day, 2, minutesOf('20:40'))[0]).toBe('20:30 7')
  })

  it('lets a booking stay where and when it is', () => {
    const own = booking('seated', '19:00', '20:30')
    expect(startsFor(dayWith(own), 2, minutesOf('20:10'), own)).toEqual([
      '19:00 1+7',
      '20:00 1+7',
      '20:30 1+7',
      '21:00 1+7',
      '21:30 1+7',
    ])
  })
})
