interface CalendarEvent {
  id: string
  /** Instants, for example `2027-03-10T19:30:00Z`. */
  startsAt: string
  endsAt: string
  title: string
  place: string
  text: string
}

/** For example `20270310T193000Z`. In UTC, so that every calendar shows the right time. */
const utc = (instant: string | Date) =>
  new Date(instant).toISOString().replace(/\.\d+/, '').replace(/[-:]/g, '')

const escape = (text: string) =>
  text.replace(/[\\;,]/g, (mark) => `\\${mark}`).replace(/\r?\n/g, '\\n')

/** A line has at most 75 bytes, and goes on after a line break and a space. */
function fold(line: string) {
  const encoder = new TextEncoder()
  let folded = ''
  let bytes = 0
  for (const letter of line) {
    const size = encoder.encode(letter).length
    if (bytes + size > 75) {
      folded += '\r\n '
      bytes = 1
    }
    folded += letter
    bytes += size
  }
  return folded
}

/** An event for any calendar app, in the format of RFC 5545. */
export const calendarFile = (event: CalendarEvent, now = new Date()) =>
  [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Vagar//Booking//EN',
    'BEGIN:VEVENT',
    `UID:${event.id}@vagar.example`,
    `DTSTAMP:${utc(now)}`,
    `DTSTART:${utc(event.startsAt)}`,
    `DTEND:${utc(event.endsAt)}`,
    `SUMMARY:${escape(event.title)}`,
    `LOCATION:${escape(event.place)}`,
    `DESCRIPTION:${escape(event.text)}`,
    'END:VEVENT',
    'END:VCALENDAR',
  ]
    .map((line) => `${fold(line)}\r\n`)
    .join('')
