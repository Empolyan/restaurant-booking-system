import { expect, test } from 'vitest'
import { addMinutes, localParts, longDay, weekdayOf } from './dates'

test('names days without moving them to another timezone', () => {
  expect(longDay('2026-12-26', 'pt-PT')).toBe('sábado, 26 de dezembro')
  expect(longDay('2027-01-08', 'pt-PT')).toBe('sexta, 8 de janeiro')
  expect(longDay('2026-12-26', 'en-GB')).toBe('Saturday 26 December')
  expect(weekdayOf('2026-12-28')).toBe(1)
  expect(weekdayOf('2026-12-27')).toBe(7)
})

test('shows moments as the restaurant sees them, in winter and in summer', () => {
  expect(localParts('2027-01-15T20:30:00Z', 'Europe/Lisbon')).toEqual({
    date: '2027-01-15',
    time: '20:30',
  })
  expect(localParts('2027-07-15T23:30:00Z', 'Europe/Lisbon')).toEqual({
    date: '2027-07-16',
    time: '00:30',
  })
})

test('counts real minutes when the clocks change', () => {
  // At 02:00 on 28 March 2027 the clocks in Lisbon jump from 01:00 to 02:00.
  const end = addMinutes('2027-03-28T00:30:00Z', 60)
  expect(localParts(end, 'Europe/Lisbon').time).toBe('02:30')
})
