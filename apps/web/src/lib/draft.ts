import type { Availability, Booking, BookingChange, NewBooking, Slot } from './booking'
import { contactFields, wrongFields, type Contact, type ContactField } from './contact'

/** Everything the visitor has chosen so far. */
export interface Draft extends Contact {
  /** More than the site can book. The restaurant takes care of those by itself. */
  tooMany: boolean
  partySize: number
  day?: string
  time?: string
}

/** What the visitor asks for, once everything is chosen. */
export type Wish = Omit<NewBooking, 'locale' | 'manageToken'>

export const toDraft = (booking: Booking): Draft => ({
  tooMany: false,
  partySize: booking.partySize,
  day: booking.date,
  time: booking.time,
  name: booking.name,
  email: booking.email,
  phone: booking.phone,
  notes: booking.notes ?? '',
})

/** The first part of the form that still needs the visitor. With none, it can be sent. */
export function openPart(
  draft: Draft,
  maxPartySize: number,
  freeTimes: string[],
): 'people' | 'time' | ContactField | undefined {
  if (draft.tooMany || draft.partySize > maxPartySize) return 'people'
  if (!draft.day || !draft.time || !freeTimes.includes(draft.time)) return 'time'
  const wrong = wrongFields(draft)
  return contactFields.find((field) => wrong.has(field))
}

/**
 * The fields in which a wish differs from a booking, and only those. After a lost answer
 * nobody knows the value of the fields that were sent, so those are `unsure` and stay in.
 */
export function changesTo(booking: Booking, wish: Wish, unsure: string[] = []): BookingChange {
  const fields = Object.entries(wish) as [keyof Wish, Wish[keyof Wish]][]
  return Object.fromEntries(
    fields.filter(([field, value]) => booking[field] !== value || unsure.includes(field)),
  )
}

/** What was asked for when no answer came back. */
export interface LostWish {
  date: string
  partySize: number
  slot: Slot
}

/**
 * After a lost answer, the last table at that time may already be the visitor's own. The
 * time then has to stay on offer, or nobody could ask again and find out.
 */
export function keepOnOffer(availability: Availability, lost: LostWish | undefined): Availability {
  const { date, partySize, slots } = availability
  if (lost?.date !== date || lost.partySize !== partySize) return availability
  if (slots.some(({ time }) => time === lost.slot.time)) return availability
  return {
    ...availability,
    slots: [...slots, lost.slot].sort((a, b) => a.time.localeCompare(b.time)),
  }
}
