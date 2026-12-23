import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'

const h1 = (page: Page) => page.getByRole('heading', { level: 1 })
const photo = (page: Page) => page.getByRole('img', { name: 'Quatro cavalas' })

test('switches language and remembers it', async ({ page }) => {
  await page.goto('/')
  await expect(h1(page)).toHaveText('Come com vagar.')
  await expect(page.locator('html')).toHaveAttribute('lang', 'pt-PT')

  await page.getByRole('button', { name: 'English' }).press('Enter')
  await expect(h1(page)).toHaveText('Take your time.')
  await expect(page).toHaveTitle(/over charcoal/)

  await page.reload()
  await expect(h1(page)).toHaveText('Take your time.')
  await expect(page.locator('html')).toHaveAttribute('lang', 'en')
})

test('shows the next free table from the booking system', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByText(/^Próxima mesa para dois: \S+, \d\d:\d\d$/)).toBeVisible()
})

test('looks further ahead when today is full or closed', async ({ page }) => {
  let asked = 0
  await page.route('**/api/availability?*', (route) => {
    asked += 1
    const slots = asked < 2 ? [] : [{ time: '12:30', startsAt: '2027-01-01T12:30:00Z' }]
    return route.fulfill({ json: { date: '2027-01-01', partySize: 2, slots } })
  })
  await page.goto('/')
  await expect(page.getByText('Próxima mesa para dois: amanhã, 12:30')).toBeVisible()
})

test('still leads to booking when the API is down', async ({ page }) => {
  await page.route(({ pathname }) => pathname.startsWith('/api/'), (route) => route.fulfill({ status: 503, json: {} }))
  await page.goto('/')
  await page.getByRole('link', { name: 'Reservar mesa' }).click()
  await expect(h1(page)).toHaveText('As reservas online abrem em breve')
})

test('shows the still photo without WebGL', async ({ page }) => {
  await page.addInitScript(() => {
    HTMLCanvasElement.prototype.getContext = () => null
  })
  await page.goto('/')
  await expect(photo(page)).toHaveCSS('opacity', '1')
})

test('shows the still photo to visitors who prefer less motion', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/')
  await expect(photo(page)).toHaveCSS('opacity', '1')
  await expect(page.locator('canvas')).toBeHidden()
})

test('works when the browser blocks storage', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, 'localStorage', {
      get: () => {
        throw new DOMException('blocked', 'SecurityError')
      },
    })
  })
  await page.goto('/')
  await expect(h1(page)).toBeVisible()
})

for (const path of ['/', '/reservar', '/estilo']) {
  test(`${path} has no accessibility violations and fits the screen`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await page.goto(path)
    await expect(h1(page)).toBeVisible()
    const { violations } = await new AxeBuilder({ page }).analyze()
    expect(violations).toEqual([])
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBe(0)
  })
}
