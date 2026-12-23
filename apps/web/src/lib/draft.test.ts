import { expect, test } from 'vitest'
import type { Availability, Booking } from './booking'
import { demoContact } from './contact'
import { changesTo, keepOnOffer, openPart, toDraft, type Draft, type Wish } from './draft'

const booking: Booking = {
  code: 'K7PM4XRT',
  status: 'confirmed',
  date: '2027-03-10',
  time: '19:30',
  startsAt: '2027-03-10T19:30:00Z',
  endsAt: '2027-03-10T21:00:00Z',
  partySize: 2,
  name: 'Ana Exemplo',
  email: 'ana@example.com',
  phone: '+351 900 000 000',
  notes: 'Uma cadeira de bebé',
  locale: 'pt',
  canChange: true,
  changeDeadline: '2027-03-10T17:30:00Z',
}
const { date, time, partySize, name, email, phone, notes } = booking
const wish: Wish = { date, time, partySize, name, email, phone, notes }

const contactOnly: Draft = { ...demoContact, tooMany: false, partySize: 2 }
const draft: Draft = { ...contactOnly, day: date, time }
const free = ['19:00', '19:30']

test('can be sent when everything is chosen', () => {
  expect(openPart(draft, 8, free)).toBeUndefined()
})

test('is never sent for a party that the form does not cover', () => {
  expect(openPart({ ...draft, tooMany: true }, 8, free)).toBe('people')
  expect(openPart({ ...draft, partySize: 9 }, 8, free)).toBe('people')
})

test('needs a day and a time that is still free', () => {
  expect(openPart({ ...contactOnly, time }, 8, free)).toBe('time')
  expect(openPart({ ...contactOnly, day: date }, 8, free)).toBe('time')
  expect(openPart({ ...draft, time: '21:00' }, 8, free)).toBe('time')
  expect(openPart(draft, 8, [])).toBe('time')
})

test('names the first wrong contact field', () => {
  expect(openPart({ ...draft, email: 'ana@', phone: '' }, 8, free)).toBe('email')
})

test('a change sends only what is different', () => {
  expect(changesTo(booking, wish)).toEqual({})
  expect(changesTo(booking, { ...wish, time: '20:00' })).toEqual({ time: '20:00' })
  expect(changesTo(booking, { ...wish, partySize: 4, name: 'Rui Exemplo' })).toEqual({
    partySize: 4,
    name: 'Rui Exemplo',
  })
})

test('a field that may have changed in a lost attempt is sent again', () => {
  expect(changesTo(booking, wish, ['time'])).toEqual({ time: '19:30' })
  expect(changesTo(booking, { ...wish, partySize: 4 }, ['time'])).toEqual({
    time: '19:30',
    partySize: 4,
  })
})

test('removing the notes is a change, and leaving them empty is not', () => {
  expect(changesTo(booking, { ...wish, notes: null })).toEqual({ notes: null })
  expect(changesTo({ ...booking, notes: null }, { ...wish, notes: null })).toEqual({})
})

test('the form opens with the booking as it is', () => {
  expect(toDraft(booking)).toEqual({
    tooMany: false,
    partySize: 2,
    day: date,
    time,
    name,
    email,
    phone,
    notes,
  })
  expect(toDraft({ ...booking, notes: null }).notes).toBe('')
})

const slot = { time: '19:30', startsAt: '2027-03-10T19:30:00Z' }
const later = { time: '20:00', startsAt: '2027-03-10T20:00:00Z' }
const lost = { date, partySize: 2, slot }

test('the time of a lost answer stays on offer, in its place', () => {
  const full: Availability = { date, partySize: 2, slots: [], reason: 'fully_booked' }
  expect(keepOnOffer(full, lost).slots).toEqual([slot])
  expect(keepOnOffer({ date, partySize: 2, slots: [later] }, lost).slots).toEqual([slot, later])
  expect(keepOnOffer({ date, partySize: 2, slots: [slot] }, lost).slots).toEqual([slot])
})

test('a lost answer changes nothing for other days and parties', () => {
  const otherDay: Availability = { date: '2027-03-11', partySize: 2, slots: [later] }
  const otherParty: Availability = { date, partySize: 4, slots: [later] }
  expect(keepOnOffer(otherDay, lost)).toBe(otherDay)
  expect(keepOnOffer(otherParty, lost)).toBe(otherParty)
  expect(keepOnOffer(otherDay, undefined)).toBe(otherDay)
})
