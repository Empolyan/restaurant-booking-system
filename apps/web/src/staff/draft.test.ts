import { describe, expect, it } from 'vitest'
import type { Booking } from './api'
import {
  changesTo,
  contactProblems,
  draftOf,
  emptyDraft,
  keepUp,
  newBooking,
  tableFor,
  withContactOf,
} from './draft'
import { minutesOf } from './time'

const booking = {
  id: 1,
  tableId: 7,
  date: '2027-03-10',
  time: '20:00',
  start: minutesOf('20:00'),
  partySize: 2,
  name: 'Ana Exemplo',
  email: null,
  phone: '+351 900 000 001',
  notes: null,
} as Booking

const start = { time: booking.start, tables: [{ id: 2, seats: 2 }, { id: 7, seats: 4 }] }

describe('tableFor', () => {
  const draft = emptyDraft(booking.date)

  it('takes the table asked for, or else the smallest', () => {
    expect(tableFor({ ...draft, tableId: 7 }, start)?.id).toBe(7)
    expect(tableFor({ ...draft, tableId: 3 }, start)?.id).toBe(2)
    expect(tableFor(draft, { ...start, tables: [] })).toBeUndefined()
  })

  it('leaves a booking on its table when it can', () => {
    expect(tableFor(draft, start, booking)?.id).toBe(7)
  })
})

describe('changesTo', () => {
  // As it was when the form opened. The booking itself may be another by now.
  const opened = draftOf(booking)

  it('sends nothing when nothing changed', () => {
    expect(changesTo(opened, opened, booking.start, undefined)).toEqual({})
  })

  it('sends only what changed, and null for what was cleared', () => {
    expect(changesTo(opened, { ...opened, phone: ' ', notes: 'Aniversário' }, 1230, 2)).toEqual({
      time: '20:30',
      tableId: 2,
      phone: null,
      notes: 'Aniversário',
    })
  })

  it('leaves out a contact that is hidden, even when it became so meanwhile', () => {
    const draft = { ...opened, name: 'Outra Pessoa', phone: '', partySize: 4 }
    expect(changesTo(opened, withContactOf(draft, opened), booking.start, undefined)).toEqual({
      partySize: 4,
    })
  })
})

describe('keepUp', () => {
  it('takes over what changed elsewhere, except where someone wrote something', () => {
    const opened = draftOf(booking)
    const written = { ...opened, partySize: 4, notes: 'Aniversário' }
    const now = { ...opened, time: minutesOf('21:00'), notes: 'Junto à janela' }
    expect(keepUp(opened, written, now)).toEqual({ ...now, partySize: 4, notes: 'Aniversário' })
  })
})

describe('newBooking', () => {
  it('leaves the table to the API unless someone asked for one', () => {
    const draft = { ...emptyDraft('2027-03-10'), name: ' Ana Exemplo ' }
    expect(newBooking(draft, 1200, undefined)).toEqual({
      date: '2027-03-10',
      time: '20:00',
      partySize: 2,
      tableId: undefined,
      name: 'Ana Exemplo',
      phone: null,
      email: null,
      notes: null,
    })
  })
})

describe('contactProblems', () => {
  it('needs a name, and contacts only if they are given', () => {
    const draft = emptyDraft('2027-03-10')
    expect(contactProblems(draft)).toEqual({ name: true, phone: false, email: false })
    expect(contactProblems({ ...draft, name: 'Ana', phone: '12', email: 'ana@' })).toEqual({
      name: false,
      phone: true,
      email: true,
    })
  })
})
