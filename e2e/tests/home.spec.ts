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
  await expect(page.getByText(/^Próxima mesa para dois: \S+, \d\d:\d\d$/).first()).toBeVisible()
})

test('looks further ahead when today is full or closed', async ({ page }) => {
  let asked = 0
  await page.route('**/api/availability?*', (route) => {
    asked += 1
    const slots = asked < 2 ? [] : [{ time: '12:30', startsAt: '2027-01-01T12:30:00Z' }]
    return route.fulfill({ json: { date: '2027-01-01', partySize: 2, slots } })
  })
  await page.goto('/')
  await expect(page.getByText('Próxima mesa para dois: amanhã, 12:30').first()).toBeVisible()
})

test('still leads to booking when the API is down', async ({ page }) => {
  await page.route(({ pathname }) => pathname.startsWith('/api/'), (route) => route.fulfill({ status: 503, json: {} }))
  await page.goto('/')
  await page.getByRole('main').getByRole('link', { name: 'Reservar mesa' }).first().click()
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
  await expect(page.locator('canvas').first()).toBeHidden()
})

test('lights one dish at a time while scrolling', async ({ page }) => {
  await page.goto('/')
  const dish = (name: string) =>
    page.getByRole('article').filter({ has: page.getByRole('heading', { name }) }).locator('..')
  const moveTo = (share: number) =>
    page.locator('#menu').evaluate((menu, share) => {
      const { top, height } = menu.getBoundingClientRect()
      window.scrollBy(0, top + (height - innerHeight) * share)
    }, share)

  await moveTo(0)
  await expect(dish('Amêijoas com alho e ervas')).toHaveCSS('opacity', '1')
  await expect(dish('Camarão na brasa')).toHaveCSS('opacity', '0')
  await moveTo(1)
  await expect(dish('Amêijoas com alho e ervas')).toHaveCSS('opacity', '0')
  await expect(dish('Figos, amêndoa e mel')).toHaveCSS('opacity', '1')
})

test('shows the opening hours, and explains when they do not load', async ({ page }) => {
  await page.goto('/')
  const visit = page.locator('#visit')
  await expect(visit.getByRole('heading', { name: 'Abrimos de terça a domingo.' })).toBeVisible()
  await expect(visit).toContainText('12:00–15:00')
  await expect(visit).toContainText('Folga: segunda.')

  await page.route('**/api/config', (route) => route.fulfill({ status: 503, json: {} }))
  await page.reload()
  const retry = visit.getByRole('button', { name: 'Tentar outra vez' })
  await expect(retry).toBeVisible({ timeout: 20_000 })
  await page.unroute('**/api/config')
  // The page may also recover by itself, which removes the button.
  await expect(async () => {
    if (await retry.isVisible()) await retry.click({ timeout: 1000 })
    await expect(visit).toContainText('12:00–15:00', { timeout: 1000 })
  }).toPass()
})

test('keeps a booking button in reach after the opening', async ({ page }) => {
  await page.goto('/')
  const book = page.getByRole('banner').getByRole('link', { name: 'Reservar mesa' })
  await expect(book).toBeHidden()
  await page.locator('#room').scrollIntoViewIfNeeded()
  await expect(book).toBeInViewport()
  await book.click()
  await expect(h1(page)).toHaveText('As reservas online abrem em breve')
})

test('the menu at the top leads to each part of the page', async ({ page, isMobile }) => {
  test.skip(isMobile, 'Phones scroll one short page without this menu')
  await page.goto('/')
  for (const [link, id] of [
    ['Ementa', 'menu'],
    ['A sala', 'room'],
    ['Horário', 'visit'],
  ] as const) {
    await page.getByRole('navigation').getByRole('link', { name: link }).click()
    await expect
      .poll(() => page.locator(`#${id}`).evaluate((part) => Math.abs(part.getBoundingClientRect().top)))
      .toBeLessThan(5)
  }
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
    if (path === '/') await expect(page.getByText('12:00–15:00')).toBeVisible()
    const { violations } = await new AxeBuilder({ page }).analyze()
    expect(violations).toEqual([])
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBe(0)
  })
}
