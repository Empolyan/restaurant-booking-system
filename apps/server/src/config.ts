/** Every number and limit of the restaurant lives here. */
export const config = {
  timezone: 'Europe/Lisbon',

  /** ISO weekdays: 1 is Monday, 7 is Sunday. */
  closedWeekdays: [1],
  services: [
    { name: 'lunch' as const, opens: '12:00', closes: '15:00' },
    { name: 'dinner' as const, opens: '19:00', closes: '23:00' },
  ],

  slotMinutes: 30,
  /** The first entry that covers the party applies. Bookings end by closing time. */
  durations: [
    { maxPartySize: 4, minutes: 90 },
    { maxPartySize: 8, minutes: 120 },
  ],
  partySize: { min: 1, max: 8 },

  /** A start exactly this many hours from now can still be booked. */
  minNoticeHours: 2,
  /** Calendar days in the restaurant's timezone. The whole last day is bookable. */
  maxDaysAhead: 60,
  /** Changes and cancellations are allowed up to and including this moment. */
  changeNoticeHours: 2,

  /** Attempts from one address, with the window in seconds. */
  signInLimit: { window: 60, max: 5 },
  /** New bookings from one address, on the site and in the demo together. Staff have no limit. */
  bookingLimit: { hours: 24, max: 10 },

  maxSuggestions: 4,
  maxBodyBytes: 10_000,
  maxLength: { name: 100, email: 254, notes: 500 },

  /** The id is the table number that staff know. */
  tables: [
    { id: 1, seats: 2 },
    { id: 2, seats: 2 },
    { id: 3, seats: 2 },
    { id: 4, seats: 2 },
    { id: 5, seats: 2 },
    { id: 6, seats: 2 },
    { id: 7, seats: 4 },
    { id: 8, seats: 4 },
    { id: 9, seats: 4 },
    { id: 10, seats: 4 },
    { id: 11, seats: 4 },
    { id: 12, seats: 6 },
    { id: 13, seats: 6 },
    { id: 14, seats: 8 },
  ],
}
