import { expect, test } from 'vitest'
import { calendarFile } from './ics'

const event = {
  id: 'K7PM4XRT',
  startsAt: '2027-07-10T19:30:00Z',
  endsAt: '2027-07-10T21:00:00Z',
  title: 'Mesa no Vagar',
  place: 'Rua do Faz de Conta, 0; Algarve',
  text: 'Código K7PM4XRT\nMesa para 2 \\ janela',
}
const file = calendarFile(event, new Date('2027-07-01T08:05:09.123Z'))
const lines = file.split('\r\n')
/** Puts folded lines together again, as a calendar app does. */
const unfolded = file.replaceAll('\r\n ', '')

test('gives the times in UTC', () => {
  expect(lines).toContain('DTSTART:20270710T193000Z')
  expect(lines).toContain('DTEND:20270710T210000Z')
  expect(lines).toContain('DTSTAMP:20270701T080509Z')
})

test('is a complete calendar with one event', () => {
  expect(lines[0]).toBe('BEGIN:VCALENDAR')
  expect(lines).toContain('VERSION:2.0')
  expect(lines).toContain('UID:K7PM4XRT@vagar.example')
  expect(file.endsWith('END:VEVENT\r\nEND:VCALENDAR\r\n')).toBe(true)
  // Every line break is the one that the format asks for.
  expect(file.replaceAll('\r\n', '')).not.toMatch(/[\r\n]/)
})

test('escapes text', () => {
  expect(unfolded).toContain('LOCATION:Rua do Faz de Conta\\, 0\\; Algarve')
  expect(unfolded).toContain('DESCRIPTION:Código K7PM4XRT\\nMesa para 2 \\\\ janela')
})

test('folds long lines at 75 bytes without breaking letters', () => {
  const text = 'ã'.repeat(200)
  const long = calendarFile({ ...event, text })
  const sizes = long.split('\r\n').map((line) => new TextEncoder().encode(line).length)
  expect(Math.max(...sizes)).toBeLessThanOrEqual(75)
  expect(long.replaceAll('\r\n ', '')).toContain(`DESCRIPTION:${text}\r\n`)
})
