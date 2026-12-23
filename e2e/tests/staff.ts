import { expect, test, type Page } from '@playwright/test'
import { quietly } from '../helpers.ts'

/** Signed in once for all tests, because the number of attempts per minute is limited. */
export const demoSession = 'test-results/demo-session.json'

interface Booking {
  id: number
  status: string
  tableId: number
  time: string
  partySize: number
  name: string
}

interface NewBooking {
  time: string
  name: string
  partySize?: number
  tableId?: number
  phone?: string
  email?: string
  notes?: string
}

async function call<T>(page: Page, method: string, path: string, data?: object): Promise<T> {
  // The API takes changes only from the site itself.
  const origin = test.info().project.use.baseURL ?? ''
  const headers = { origin }
  const answer = await quietly(page.request.fetch(`/api/staff${path}`, { method, data, headers }))
  expect(answer.ok(), `${method} ${path}: ${answer.status()}`).toBe(true)
  return (await answer.json()) as T
}

/** A day of the restaurant, prepared as if a colleague did it on another screen. */
export class Day {
  readonly page: Page
  readonly date: string

  constructor(page: Page, date: string) {
    this.page = page
    this.date = date
  }

  async bookings() {
    const day = await call<{ bookings: Booking[] }>(this.page, 'GET', `/day?date=${this.date}`)
    return day.bookings
  }

  book({ partySize = 2, ...booking }: NewBooking) {
    return call<Booking>(this.page, 'POST', '/bookings', { date: this.date, partySize, ...booking })
  }

  change(id: number, change: object) {
    return call<Booking>(this.page, 'PATCH', `/bookings/${id}`, change)
  }

  setStatus(id: number, status: string) {
    return call<Booking>(this.page, 'POST', `/bookings/${id}/status`, { status })
  }

  /** Makes it this day and this time in the browser. The API keeps the real time. */
  async setTime(time: string) {
    await this.page.clock.setFixedTime(inLisbon(this.date, time))
  }
}

/**
 * An open day without bookings, years ahead. Every test gets its own, so that
 * tests do not meet each other, the demo data or bookings of earlier runs.
 */
export async function emptyDay(page: Page, isOpen = true): Promise<Day> {
  const days = Math.floor(Math.random() * 365 * 65)
  const date = new Date(Date.UTC(2030, 0, 1 + days))
  const isMonday = date.getUTCDay() === 1
  const day = new Day(page, date.toISOString().slice(0, 10))
  if (isMonday === isOpen || (await day.bookings()).length > 0) return emptyDay(page, isOpen)
  return day
}

function inLisbon(date: string, time: string) {
  const format = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Lisbon', timeStyle: 'short' })
  const instants = ['Z', '+01:00'].map((offset) => new Date(`${date}T${time}:00${offset}`))
  const found = instants.find((instant) => format.format(instant) === time)
  if (!found) throw new Error(`${time} does not exist on ${date}`)
  return found
}

/** The details of a booking or a table, or a form. */
export const panel = (page: Page) => page.getByRole('complementary')
export const message = (page: Page) => page.getByRole('region', { name: 'Mensagens' })
export const save = (page: Page) => page.getByRole('button', { name: 'Guardar reserva' })

/** Returning to the tab asks the API again at once, instead of a few seconds later. */
export const returnToTab = (page: Page) =>
  page.evaluate(() => document.dispatchEvent(new Event('visibilitychange', { bubbles: true })))

/** The radio itself is invisible, and people press the box around it. */
export const choose = (page: Page, group: string, name: string) =>
  page
    .getByRole('radiogroup', { name: group })
    .locator('label')
    .filter({ hasText: new RegExp(`^${name}$`) })
    .click()
