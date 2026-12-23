import { randomBytes } from 'node:crypto'
import AxeBuilder from '@axe-core/playwright'
import { expect, type APIRequestContext, type Locator, type Page } from '@playwright/test'

export const h1 = (page: Page) => page.getByRole('heading', { level: 1 })

/** Phones keep the links and the language behind a button. */
export async function openNavigation(page: Page) {
  await expect(h1(page)).toBeVisible()
  const button = page.getByRole('button', { name: /Abrir a navegação|Open the navigation/ })
  if (await button.isVisible()) await button.click()
}

/**
 * Test machines often have no graphics card, and drawing the fire then slows down
 * everything else. Without it the site shows its still photos.
 */
export async function prepareFilm(page: Page, lit = false) {
  await page.addInitScript((lit) => {
    const original = HTMLCanvasElement.prototype.getContext as (
      ...args: unknown[]
    ) => RenderingContext | null
    HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, type: string) {
      return lit ? original.call(this, type, { alpha: false, antialias: false }) : null
    } as typeof HTMLCanvasElement.prototype.getContext
  }, lit)
}

export async function expectAccessible(page: Page) {
  // Where React Aria tells screen readers that a button is busy. It keeps the words for
  // seven seconds, also when the button that they point to is gone.
  const { violations } = await new AxeBuilder({ page }).exclude('[data-live-announcer]').analyze()
  expect(violations).toEqual([])
  await expectToFit(page)
}

export async function expectToFit(page: Page) {
  // Not `innerWidth`, which grows on phones together with a page that is too wide.
  const tooWide = () => document.documentElement.scrollWidth - document.documentElement.clientWidth
  expect(await page.evaluate(tooWide)).toBe(0)
}

/** A time in the restaurant, as the API writes it. */
export const instantOf = (date: string, time: string) =>
  Temporal.PlainDateTime.from(`${date}T${time}`).toZonedDateTime('Europe/Lisbon').toInstant()

const addDays = (date: string, days: number) =>
  new Date(Date.parse(date) + days * 86_400_000).toISOString().slice(0, 10)

async function bookingWindow(request: APIRequestContext) {
  const { bookingWindow, closedWeekdays } = await (await request.get('/api/config')).json()
  const { firstDate, lastDate } = bookingWindow as { firstDate: string; lastDate: string }
  const isOpen = (date: string) =>
    !(closedWeekdays as number[]).includes(new Date(date).getUTCDay() || 7)
  return { firstDate, lastDate, isOpen }
}

/**
 * A day on which a party can still come at any of these times. Taken at random from the
 * weeks ahead, because all tests share one database and run at the same time.
 */
export async function findDay(request: APIRequestContext, partySize: number, times: string[]) {
  const { firstDate, lastDate, isOpen } = await bookingWindow(request)
  const days: string[] = []
  for (let day = addDays(firstDate, 7); day < lastDate; day = addDays(day, 1)) {
    if (isOpen(day)) days.push(day)
  }
  const start = Math.floor(Math.random() * days.length)
  for (const date of [...days.slice(start), ...days.slice(0, start)]) {
    const answer = await request.get('/api/availability', { params: { date, partySize } })
    const { slots } = (await answer.json()) as { slots: { time: string }[] }
    if (times.every((time) => slots.some((slot) => slot.time === time))) return date
  }
  throw new Error('No day is free')
}

/** The last day that can be booked. */
export async function findLastDay(request: APIRequestContext) {
  const { lastDate, isOpen } = await bookingWindow(request)
  return isOpen(lastDate) ? lastDate : addDays(lastDate, -1)
}

interface Wish {
  date: string
  time: string
  partySize: number
  name?: string
}

/** Books without the site and returns the token of the private link. */
export async function book(request: APIRequestContext, wish: Wish) {
  const contact = { name: 'Ana Exemplo', email: 'ana@example.com', phone: '+351 900 000 000' }
  const manageToken = randomBytes(32).toString('base64url')
  const data = { ...contact, locale: 'pt', manageToken, ...wish }
  expect((await quietly(request.post('/api/bookings', { data }))).status()).toBe(201)
  return manageToken
}

export const change = (request: APIRequestContext, token: string, data: object) =>
  quietly(
    request.patch('/api/bookings/manage', { data, headers: { Authorization: `Bearer ${token}` } }),
  )

export const cancel = (request: APIRequestContext, token: string) =>
  quietly(
    request.post('/api/bookings/manage/cancel', { headers: { Authorization: `Bearer ${token}` } }),
  )

/**
 * Lets go of requests that are still on their way when a test ends. Playwright
 * would report them as errors, with their cookies, and the logs of CI are public.
 */
export const dropRequests = (page: Page) => page.unrouteAll({ behavior: 'ignoreErrors' })

/** Says that a request failed, without the cookies and tokens that Playwright would print. */
export const quietly = <T>(request: Promise<T>) =>
  request.catch((error: Error): never => {
    throw new Error(error.message.split('\n')[0])
  })

/** Gives the table back, so that the days do not fill up over many runs. */
export async function cancelShownBooking(page: Page, request: APIRequestContext) {
  const { pathname, hash } = new URL(page.url())
  if (pathname === '/reserva' && hash) await cancel(request, hash.slice(1))
}

/** Presses the round choice with these words: people, a time or an allergen. */
export const choose = (page: Page, words: string) =>
  page.locator('label').filter({ hasText: new RegExp(`^${words}$`) }).click()

/** Finds a day in the calendar, which starts at the current month. */
export async function chooseDay(page: Page, request: APIRequestContext, date: string) {
  const { firstDate } = await bookingWindow(request)
  const month = (day: string) => Number(day.slice(0, 4)) * 12 + Number(day.slice(5, 7))
  // The calendar has a second button like this one, only for screen readers.
  const next = page.getByRole('button', { name: /^(Próximo|Next)$/ }).first()
  for (let left = month(date) - month(firstDate); left > 0; left--) await next.click()
  await dayIn(page, date).click()
}

export function dayIn(page: Page, date: string): Locator {
  const [year, month, day] = date.split('-').map(Number)
  const name = (locale: string) =>
    new Intl.DateTimeFormat(locale, { month: 'long', timeZone: 'UTC' }).format(new Date(date))
  if (!year || !month || !day) throw new Error('Not a date')
  const words = [`${day} de ${name('pt-PT')} de ${year}`, `${day} ${name('en-GB')} ${year}`]
  return page.getByRole('button', { name: new RegExp(`(^|\\D)(${words.join('|')})`) })
}
