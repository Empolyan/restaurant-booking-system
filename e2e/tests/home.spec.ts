import { expect, test, type Page } from '@playwright/test'
import { dropRequests, expectAccessible, h1, openNavigation, prepareFilm } from '../helpers.ts'

const photo = (page: Page) => page.getByRole('img', { name: 'Quatro cavalas' })
const fire = (page: Page) => page.locator('canvas').first()

/** How bright a part of the screen is, from 0 to 255. Black photos give about 4. */
async function brightness(page: Page, clip: { x: number; y: number; width: number; height: number }) {
  const picture = (await page.screenshot({ clip })).toString('base64')
  return page.evaluate(async (picture) => {
    const bytes = Uint8Array.from(atob(picture), (letter) => letter.charCodeAt(0))
    const image = await createImageBitmap(new Blob([bytes]))
    const canvas = new OffscreenCanvas(image.width, image.height)
    const context = canvas.getContext('2d')
    if (!context) throw new Error('No canvas')
    context.drawImage(image, 0, 0)
    const { data } = context.getImageData(0, 0, image.width, image.height)
    let sum = 0
    for (let i = 0; i < data.length; i += 4) sum += Math.max(data[i] ?? 0, data[i + 1] ?? 0)
    return sum / (data.length / 4)
  }, picture)
}

// Only the tests about the fire light it, on a small screen.
test.beforeEach(async ({ page }, { tags }) => {
  const lit = tags.includes('@fire')
  if (lit) await page.setViewportSize({ width: 640, height: 600 })
  await prepareFilm(page, lit)
})
test.afterEach(({ page }) => dropRequests(page))

test('switches language and remembers it', async ({ page }) => {
  await page.goto('/')
  await expect(h1(page)).toHaveText('Come com vagar.')
  await expect(page.locator('html')).toHaveAttribute('lang', 'pt-PT')

  await openNavigation(page)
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
  await expect(h1(page)).toHaveText('Quando vens?')
})

test('shows the still photo without WebGL', async ({ page }) => {
  await page.goto('/')
  await expect(photo(page)).toHaveCSS('opacity', '1')
  await expect(fire(page)).toBeHidden()
})

test('shows the still photo to visitors who prefer less motion', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/')
  await expect(photo(page)).toHaveCSS('opacity', '1')
  await expect(fire(page)).toBeHidden()
  await expect(page.getByRole('button', { name: 'Parar o movimento' })).toHaveCount(0)
})

test('shows one scene at a time, and always all of it', async ({ page }) => {
  await page.goto('/')
  const scene = (name: string) =>
    page.locator('[data-state]').filter({ has: page.getByRole('heading', { name }) })
  const scroll = (screens: number) =>
    page.evaluate((screens) => scrollBy(0, screens * innerHeight), screens)

  await expect(scene('Come com')).toHaveAttribute('data-state', 'now')
  // A little scrolling is enough, and the change then runs to its end by itself.
  await scroll(0.3)
  await expect(scene('Come com')).toHaveAttribute('data-state', 'past')
  await expect(scene('Amêijoas com alho e ervas')).toHaveAttribute('data-state', 'now')
  await expect(page.getByRole('img', { name: 'Taça de amêijoas' })).toHaveCSS('opacity', '1')
  await expect(photo(page)).toHaveCSS('opacity', '0')

  await scroll(-0.3)
  await expect(scene('Come com')).toHaveAttribute('data-state', 'now')
  await scroll(10)
  await expect(scene('Abrimos de terça a domingo.')).toHaveAttribute('data-state', 'now')
})

test('the words of every scene fit on the screen', async ({ page, isMobile }) => {
  test.slow()
  const sizes = isMobile
    ? [
        { width: 360, height: 640 },
        { width: 820, height: 1180 },
      ]
    : [
        { width: 1366, height: 625 },
        { width: 1024, height: 600 },
      ]
  await page.goto('/')
  await expect(page.getByText('12:00–15:00')).toBeAttached()
  await page.addStyleTag({ content: '* { transition: none !important; animation: none !important }' })
  for (const size of sizes) {
    await page.setViewportSize(size)
    const scenes = page.locator('[data-state]')
    for (let index = 0; index < (await scenes.count()); index++) {
      await page.evaluate((index) => scrollTo(0, index * 0.8 * innerHeight), index)
      const scene = scenes.nth(index)
      await expect(scene).toHaveAttribute('data-state', 'now')
      const cut = () =>
        scene.evaluate((element) =>
          [...element.querySelectorAll('h1, h2:not(.sr-only), h3, p, dt, dd, a, button')]
            .filter((word) => word.getClientRects().length > 0)
            .filter((word) => {
              const { top, right, bottom } = word.getBoundingClientRect()
              return top < 56 || right > innerWidth || bottom > innerHeight
            })
            .map((word) => word.textContent),
        )
      await expect.poll(cut, { message: `scene ${index} at ${size.width}` }).toEqual([])
    }
  }
})

test('brings back the opening when the keyboard reaches it', async ({ page }) => {
  await page.goto('/')
  await expect(h1(page)).toBeVisible()
  await page.evaluate(() => scrollBy(0, innerHeight * 2))
  await expect(page.locator('[data-state]').first()).toHaveAttribute('data-state', 'past')
  const book = page.getByRole('main').getByRole('link', { name: 'Reservar mesa' }).first()
  await book.focus()
  await expect(book).toBeInViewport()
  await expect(page.locator('[data-state]').first()).toHaveAttribute('data-state', 'now')
})

test('shows the opening hours, and explains when they do not load', async ({ page }) => {
  test.slow()
  await page.goto('/')
  const visit = page.locator('[data-state]').last()
  await expect(visit.getByRole('heading', { name: 'Abrimos de terça a domingo.' })).toBeVisible()
  await expect(visit).toContainText('12:00–15:00')
  await expect(visit).toContainText('Folga: segunda.')

  await page.route('**/api/config', (route) => route.fulfill({ status: 503, json: {} }))
  await page.reload()
  const retry = visit.getByRole('button', { name: 'Tentar outra vez' })
  await expect(retry).toBeVisible({ timeout: 20_000 })
  await page.evaluate(() => scrollTo(0, document.body.scrollHeight))
  await expect(visit).toHaveAttribute('data-state', 'now')
  await page.unroute('**/api/config')
  // The page may also recover by itself, which removes the button.
  await expect(async () => {
    if (await retry.isVisible()) await retry.click({ timeout: 5000 })
    await expect(visit).toContainText('12:00–15:00', { timeout: 5000 })
  }).toPass()
})

test('keeps a booking button in reach after the opening', async ({ page }) => {
  await page.goto('/')
  const book = page.getByRole('banner').getByRole('link', { name: 'Reservar mesa' })
  await expect(book).toBeHidden()
  await page.locator('#room').scrollIntoViewIfNeeded()
  await expect(book).toBeInViewport()
  await book.click()
  await expect(h1(page)).toHaveText('Quando vens?')
})

test('the navigation leads to each part of the page', async ({ page }) => {
  await page.goto('/')
  for (const [link, id, words] of [
    ['A sala', 'room', 'Catorze mesas'],
    ['Horário', 'visit', 'Abrimos'],
  ] as const) {
    await openNavigation(page)
    await page.getByRole('navigation').getByRole('link', { name: link }).click()
    const part = page.locator(`#${id}`)
    await expect
      .poll(() => part.evaluate((element) => Math.abs(element.getBoundingClientRect().top)))
      .toBeLessThan(5)
    // The keyboard goes on from there, not from the header.
    await expect(page.locator(':focus')).toContainText(words)
  }
})

test('closes the phone navigation with Escape', async ({ page, isMobile }) => {
  test.skip(!isMobile, 'Wide screens show the links')
  await page.goto('/')
  await openNavigation(page)
  await expect(page.getByRole('dialog')).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog')).toBeHidden()
  await expect(page.getByRole('button', { name: 'Abrir a navegação' })).toBeFocused()
})

test('closes the phone navigation when the browser goes back', async ({ page, isMobile }) => {
  test.skip(!isMobile, 'Wide screens show the links')
  await page.goto('/ementa')
  await page.getByRole('main').getByRole('link', { name: 'Reservar mesa' }).click()
  await expect(h1(page)).toHaveText('Quando vens?')
  await openNavigation(page)
  await expect(page.getByRole('dialog')).toBeVisible()
  await page.goBack()
  await expect(page.getByRole('dialog')).toBeHidden()
  await expect(h1(page)).toHaveText('Ementa')
  // It does not come back by itself either.
  await page.goForward()
  await expect(h1(page)).toHaveText('Quando vens?')
  await expect(page.getByRole('dialog')).toBeHidden()
})

test('the fire survives a turned screen and a lost graphics context', { tag: '@fire' }, async ({ page }) => {
  test.slow()
  const upright = { width: 400, height: 640 }
  const sideways = { width: 640, height: 600 }
  // Counts how often each canvas draws.
  await page.addInitScript(() => {
    const draws = new WeakMap<object, number>()
    const original = WebGL2RenderingContext.prototype.drawArrays
    WebGL2RenderingContext.prototype.drawArrays = function (...args) {
      draws.set(this.canvas, (draws.get(this.canvas) ?? 0) + 1)
      original.apply(this, args)
    }
    Object.assign(window, { drawsOf: (canvas: object) => draws.get(canvas) ?? 0 })
  })
  await page.goto('/')
  await expect(fire(page)).toBeVisible()
  for (const size of [upright, sideways, upright, sideways]) {
    await page.setViewportSize(size)
    await page.waitForTimeout(60)
  }
  await page.waitForTimeout(500)

  const perFrame = await fire(page).evaluate(async (canvas) => {
    const drawsOf = (window as unknown as { drawsOf: (canvas: Element) => number }).drawsOf
    const before = drawsOf(canvas)
    for (let i = 0; i < 20; i++) await new Promise(requestAnimationFrame)
    return (drawsOf(canvas) - before) / 20
  })
  // Two fires on one canvas would draw twice.
  expect(perFrame).toBeLessThan(1.3)
  // On a very slow machine the film has given up by now, and the photo shows instead.
  if (await fire(page).isVisible()) expect(perFrame).toBeGreaterThan(0)

  await fire(page).evaluate((canvas) => {
    const gl = (canvas as HTMLCanvasElement).getContext('webgl2')
    gl?.getExtension('WEBGL_lose_context')?.loseContext()
  })
  await expect(photo(page)).toHaveCSS('opacity', '1')
})

// Without words in the way: the coals on the left, and the fish on the right.
const coals = { x: 0, y: 150, width: 260, height: 300 }
const fish = { x: 340, y: 100, width: 280, height: 380 }

for (const start of ['/#visit', '/reservar']) {
  test(`shows the photos when a visit starts at ${start}`, { tag: '@fire' }, async ({ page }) => {
    test.slow()
    await page.goto(start)
    if (start === '/reservar') {
      await openNavigation(page)
      await page.getByRole('navigation').getByRole('link', { name: 'Horário' }).click()
    }
    await expect(page.locator('[data-state]').last()).toHaveAttribute('data-state', 'now', {
      timeout: 20_000,
    })
    await expect.poll(() => brightness(page, coals), { timeout: 20_000 }).toBeGreaterThan(20)

    await page.evaluate(() => scrollTo(0, 0))
    await expect.poll(() => brightness(page, fish), { timeout: 20_000 }).toBeGreaterThan(30)
  })
}

test('stopped photos are lit, whole and the right ones', { tag: '@fire' }, async ({ page }) => {
  test.slow()
  await page.goto('/')
  // Right after loading, when the fire has only just begun.
  await page.getByRole('main').getByRole('button', { name: 'Parar o movimento' }).click()
  await expect.poll(() => brightness(page, fish)).toBeGreaterThan(30)

  await page.evaluate(() => scrollTo(0, document.body.scrollHeight))
  await expect.poll(() => brightness(page, coals), { timeout: 20_000 }).toBeGreaterThan(20)

  await page.evaluate(() => scrollTo(0, 0))
  // Another scene still covers the link before that, and trying to click it scrolls away.
  await expect(page.locator('[data-state]').first()).toHaveAttribute('data-state', 'now')
  await page.getByRole('main').getByRole('link', { name: 'Reservar mesa' }).first().click()
  await expect(h1(page)).toHaveText('Quando vens?')
  // The photo of the next page is stopped too.
  const toggle = page.getByRole('button', { name: 'Parar o movimento' })
  await expect(toggle).toHaveAttribute('aria-pressed', 'true')
  await page.goBack()
  await expect.poll(() => brightness(page, fish), { timeout: 20_000 }).toBeGreaterThan(30)
})

test('keeps the scene when a phone is turned', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/')
  await expect(h1(page)).toBeVisible()
  await page.evaluate(() => scrollTo(0, 3 * 0.8 * innerHeight))
  const pot = page.getByRole('heading', { name: 'O tacho do dia' })
  await expect(page.locator('[data-state=now]')).toContainText('O tacho do dia')
  await page.setViewportSize({ width: 844, height: 390 })
  // Sideways there is no room for the film, and all scenes are normal sections.
  await expect(page.locator('[data-state=now]')).toHaveCount(8)
  await expect(pot).toBeInViewport()
  await page.setViewportSize({ width: 390, height: 844 })
  await expect(page.locator('[data-state=now]')).toHaveCount(1)
  await expect(page.locator('[data-state=now]')).toContainText('O tacho do dia')
  await expect(page.locator('[data-state]')).toHaveCount(8)
})

test('the visitor can stop the movement', { tag: '@fire' }, async ({ page }) => {
  test.slow()
  await page.goto('/')
  await expect(fire(page)).toBeVisible()
  const toggle = page.getByRole('main').getByRole('button', { name: 'Parar o movimento' })
  await toggle.click()
  await expect(toggle).toHaveAttribute('aria-pressed', 'true')

  const picture = () => fire(page).screenshot({ animations: 'disabled' })
  const before = await picture()
  await page.waitForTimeout(400)
  expect((await picture()).equals(before)).toBe(true)
})

test('leads visitors to the staff dashboard', async ({ page }) => {
  await page.goto('/ementa')
  await page.getByRole('contentinfo').getByRole('link', { name: 'Painel da equipa' }).click()
  await expect(h1(page)).toHaveText('Bom serviço')
})

test('describes itself to search engines and in shared links', async ({ page, request }) => {
  const description = page.locator('meta[name="description"]')
  await page.goto('/')
  await expect(description).toHaveAttribute('content', /^Peixe na brasa/)
  await page.goto('/ementa')
  await expect(description).toHaveCount(1)
  await expect(description).toHaveAttribute('content', /^A ementa do Vagar/)

  const image = await page.locator('meta[property="og:image"]').getAttribute('content')
  const icon = await page.locator('link[rel="icon"]').getAttribute('href')
  for (const file of [new URL(image ?? '').pathname, icon ?? '']) {
    expect((await request.get(file)).headers()['content-type']).toContain('image/')
  }
})

test('says when a page does not exist', async ({ page }) => {
  await page.goto('/nada')
  await expect(h1(page)).toHaveText('Não há nada nesta mesa')
  await page.getByRole('main').getByRole('link').click()
  await expect(h1(page)).toHaveText('Come com vagar.')
})

test('nothing is cut off on very small screens or at a high zoom', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 256 })
  await page.goto('/')
  const heading = page.getByRole('heading', { name: 'Amêijoas com alho e ervas' })
  await heading.scrollIntoViewIfNeeded()
  const cut = await page.evaluate(() =>
    [...document.querySelectorAll('h1, h2, h3, p, dt, dd, a, button')]
      .filter((element) => element.getClientRects().length > 0 && !element.closest('.sr-only'))
      .filter((element) => {
        const { left, right } = element.getBoundingClientRect()
        return left < -1 || right > innerWidth + 1
      })
      .map((element) => element.textContent),
  )
  expect(cut).toEqual([])
  const article = page.getByRole('article').first()
  const [box, title] = [await article.boundingBox(), await heading.boundingBox()]
  expect(title?.y).toBeGreaterThan(box?.y ?? Infinity)
})

test('"today" follows the calendar of the visitor', async ({ browser }) => {
  // Early on 15 January in Lisbon, and still the 14th in New York.
  const context = await browser.newContext({ locale: 'en-US', timezoneId: 'America/New_York' })
  const page = await context.newPage()
  await page.clock.setFixedTime('2027-01-15T02:00:00Z')
  await page.route('**/api/config', async (route) => {
    const response = await route.fetch()
    const rules = await response.json()
    rules.bookingWindow.firstDate = '2027-01-15'
    await route.fulfill({ json: rules })
  })
  await page.route('**/api/availability?*', (route) =>
    route.fulfill({
      json: {
        date: '2027-01-15',
        partySize: 2,
        slots: [{ time: '12:00', startsAt: '2027-01-15T12:00:00Z' }],
      },
    }),
  )
  await page.goto('/')
  await expect(page.getByText('Next table for two: tomorrow, 12:00').first()).toBeVisible()
  await context.close()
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

for (const path of ['/', '/reservar', '/privacidade', '/estilo']) {
  test(`${path} has no accessibility violations and fits the screen`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await page.goto(path)
    await expect(h1(page)).toBeVisible()
    if (path === '/') await expect(page.getByText('12:00–15:00')).toBeVisible()
    await expectAccessible(page)
  })
}
