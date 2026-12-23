import AxeBuilder from '@axe-core/playwright'
import { expect, test } from '@playwright/test'

const h1 = (page: import('@playwright/test').Page) => page.getByRole('heading', { level: 1 })

test('switches language and remembers it', async ({ page }) => {
  await page.goto('/')
  await expect(h1(page)).toHaveText('Come com vagar.')
  await expect(page.locator('html')).toHaveAttribute('lang', 'pt-PT')

  await page.getByRole('button', { name: 'English' }).press('Enter')
  await expect(h1(page)).toHaveText('Take your time.')
  await expect(page).toHaveTitle(/unhurried/)

  await page.reload()
  await expect(h1(page)).toHaveText('Take your time.')
  await expect(page.locator('html')).toHaveAttribute('lang', 'en')
})

test('shows the opening hours, by the clock of the restaurant', async ({ page }) => {
  // Still Sunday in Lisbon, although it is already Monday further east.
  await page.clock.setFixedTime('2027-01-10T23:30:00Z')
  await page.goto('/')
  await expect(page.getByText('Hoje abrimos 12:00–15:00 · 19:00–23:00')).toBeVisible()
  await expect(page.getByRole('row', { name: /segunda/i })).toContainText('Fechado')
  await expect(page.locator('tr[aria-current=date]')).toContainText(/domingo/i)

  await page.clock.setFixedTime('2027-01-11T12:00:00Z')
  await page.reload()
  await expect(page.getByText('Hoje estamos fechados')).toBeVisible()
})

test('offers another try when the hours do not load', async ({ page }) => {
  await page.route('**/api/config', (route) => route.fulfill({ status: 503, json: {} }))
  await page.goto('/')
  const retry = page.getByRole('button', { name: 'Tentar outra vez' })
  await expect(retry).toBeVisible({ timeout: 15_000 })

  await page.unroute('**/api/config')
  await retry.click()
  await expect(page.getByRole('row', { name: /domingo/i })).toBeVisible()
})

test('the booking button is always in reach', async ({ page }) => {
  await page.goto('/')
  const book = page.getByRole('banner').getByRole('link', { name: 'Reservar mesa' })
  await page.getByRole('contentinfo').scrollIntoViewIfNeeded()
  await expect(book).toBeInViewport()
  await book.click()
  await expect(h1(page)).toHaveText('As reservas online abrem em breve')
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
    if (path === '/') await expect(page.getByRole('table')).toBeVisible()
    const { violations } = await new AxeBuilder({ page }).analyze()
    expect(violations).toEqual([])
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBe(0)
  })
}
