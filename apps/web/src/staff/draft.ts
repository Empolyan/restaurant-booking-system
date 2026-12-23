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

/** Only what is different, so that nothing else of the booking is touched. */
export function changesTo(
  booking: Booking,
  draft: Draft,
  time: number,
  tableId: number | undefined,
): Schemas['StaffBookingChange'] {
  const next = newBooking(draft, time, tableId ?? booking.tableId)
  if (tableId === undefined) delete next.tableId
  return Object.fromEntries(
    Object.entries(next).filter(([field, value]) => value !== booking[field as keyof Booking]),
  )
}
