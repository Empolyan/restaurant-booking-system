import type { components } from '../api/schema'
import type { Booking } from './api'
import type { Start } from './service'
import { timeOf } from './time'

type Schemas = components['schemas']

/** A booking as someone fills it in. Empty contact fields are empty texts. */
export interface Draft {
  partySize: number
  date: string
  /** In minutes since midnight. */
  time: number | undefined
  /** The table that someone asked for. Without one, the smallest free table does. */
  tableId: number | undefined
  name: string
  phone: string
  email: string
  notes: string
}

export const emptyDraft = (date: string): Draft => ({
  partySize: 2,
  date,
  time: undefined,
  tableId: undefined,
  name: '',
  phone: '',
  email: '',
  notes: '',
})

export const draftOf = (booking: Booking): Draft => ({
  partySize: booking.partySize,
  date: booking.date,
  time: booking.start,
  tableId: undefined,
  name: booking.name,
  phone: booking.phone ?? '',
  email: booking.email ?? '',
  notes: booking.notes ?? '',
})

/**
 * The table that the booking gets: the one asked for if it is free, or else the
 * one it already has, or else the smallest. Undefined when all are taken.
 */
export function tableFor({ tableId }: Draft, start: Start | undefined, moving?: Booking) {
  const free = (id: number | undefined) => start?.tables.find((table) => table.id === id)
  return free(tableId) ?? free(moving?.tableId) ?? start?.tables[0]
}

/** The draft as it opened in name, contacts and notes, for a booking that hides them. */
export const withContactOf = (draft: Draft, { name, phone, email, notes }: Draft): Draft => ({
  ...draft,
  name,
  phone,
  email,
  notes,
})

export const isDifferent = (a: Draft, b: Draft) =>
  (Object.keys(a) as (keyof Draft)[]).some((field) => a[field] !== b[field])

/** The booking as it is `now`, with what someone wrote in the form since it opened. */
export function keepUp(opened: Draft, draft: Draft, now: Draft): Draft {
  const written = Object.entries(draft).filter(
    ([field, value]) => value !== opened[field as keyof Draft],
  )
  return { ...now, ...Object.fromEntries(written) }
}

/** The contact fields that the API would refuse. */
export function contactProblems({ name, phone, email }: Draft) {
  return {
    name: !/\p{L}/u.test(name),
    phone: phone.trim() !== '' && !/^[+(]?\d[\d ().-]{5,28}$/.test(phone.trim()),
    email: email.trim() !== '' && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.trim()),
  }
}

/** What to send for a new booking. The table goes along only when someone asked for it. */
export function newBooking(
  { partySize, date, name, phone, email, notes }: Draft,
  time: number,
  tableId: number | undefined,
): Schemas['NewStaffBooking'] {
  return {
    date,
    time: timeOf(time),
    partySize,
    tableId,
    name: name.trim(),
    phone: phone.trim() || null,
    email: email.trim() || null,
    notes: notes.trim() || null,
  }
}

/**
 * Only what someone changed in the form since it opened. The booking itself may
 * have changed elsewhere meanwhile, and that has to stay.
 */
export function changesTo(
  opened: Draft,
  draft: Draft,
  time: number,
  tableId: number | undefined,
): Schemas['StaffBookingChange'] {
  const before = newBooking(opened, opened.time ?? time, undefined)
  return Object.fromEntries(
    Object.entries(newBooking(draft, time, tableId)).filter(
      ([field, value]) => value !== before[field as keyof typeof before],
    ),
  )
}
