import { readFile } from 'node:fs/promises'
import { expect, test, type Locator, type Page } from '@playwright/test'
import {
  cancel,
  cancelShownBooking,
  choose,
  chooseDay,
  dayIn,
  expectAccessible,
  expectToFit,
  findDay,
  findLastDay,
  h1,
  instantOf,
  openNavigation,
  dropRequests,
  prepareFilm,
} from '../helpers.ts'

const field = (page: Page, name: string) => page.getByRole('textbox', { name })
const send = (page: Page) => page.getByRole('button', { name: 'Reservar esta mesa' })

/** Presses Tab until the element has the focus. */
async function tabTo(page: Page, target: Locator) {
  for (let presses = 0; presses < 25; presses++) {
    await page.keyboard.press('Tab')
    if (await target.evaluate((element) => element === document.activeElement)) return
  }
  throw new Error('The keyboard does not get there')
}

test.beforeEach(({ page }) => prepareFilm(page))
test.afterEach(({ page }) => dropRequests(page))
test.afterEach(({ page, request }) => cancelShownBooking(page, request))

test('books a table, and the private link leads back to it', async ({ page, request, browser }) => {
  const day = await findDay(request, 4, ['20:00'])
  await page.goto('/ementa')
  await page.getByRole('main').getByRole('link', { name: 'Reservar mesa' }).click()
  await choose(page, '4')
  await chooseDay(page, request, day)
  await choose(page, '20:00')
  await field(page, 'Nome').fill('João "Zé" d\'Ávila <b>')
  await field(page, 'Mais alguma coisa? (opcional)').fill('Uma cadeira de bebé')
  await expect(page.getByText(/^Mesa para 4, .+, das 20:00 às 21:30\.$/)).toBeVisible()
  await send(page).click()

  await expect(h1(page)).toHaveText('A mesa é tua')
  await expect(page).toHaveTitle('A tua reserva · Vagar')
  await expect(page.locator('dl')).toContainText('João "Zé" d\'Ávila <b>')
  await expect(page.locator('dl')).toContainText('Uma cadeira de bebé')
  await expect(field(page, 'Ligação privada')).toHaveValue(page.url())
  const code = (await page.getByRole('definition').first().textContent()) ?? ''
  expect(code).toMatch(/^[A-Z2-9]{8}$/)

  await page.reload()
  await expect(h1(page)).toHaveText('A mesa é tua')

  // On another device, without anything that this browser remembers.
  const context = await browser.newContext()
  const elsewhere = await context.newPage()
  await prepareFilm(elsewhere)
  await elsewhere.goto(page.url())
  await expect(h1(elsewhere)).toHaveText('A tua mesa')
  await expect(elsewhere.locator('dl')).toContainText(code)
  await context.close()

  // Back leads to the page before the form, which was already sent.
  await page.goBack()
  await expect(h1(page)).toHaveText('Ementa')
  await page.goForward()
  await expect(h1(page)).toHaveText('A mesa é tua')
})

test('books in English from another time zone, and saves it to the calendar', async ({
  browser,
  request,
}) => {
  const day = await findDay(request, 2, ['19:30'])
  const context = await browser.newContext({ locale: 'en-US', timezoneId: 'America/New_York' })
  const page = await context.newPage()
  await prepareFilm(page)
  await page.goto('/reservar')
  await expect(h1(page)).toHaveText('When are you coming?')
  await chooseDay(page, request, day)
  await expect(page.getByText('These are the times in Portugal.')).toBeVisible()
  await choose(page, '19:30')
  await page.getByRole('button', { name: 'Book this table' }).click()
  await expect(h1(page)).toHaveText('The table is yours')

  const saved = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Add to calendar' }).click()
  const file = await saved
  const code = await page.getByRole('definition').first().textContent()
  expect(file.suggestedFilename()).toBe(`vagar-${code}.ics`)
  const event = await readFile(await file.path(), 'utf8')
  // In UTC, which is Lisbon time in winter and one hour less in summer.
  const noon = new Date(`${day}T12:00Z`)
  const hour = noon.toLocaleString('en-GB', { hour: '2-digit', timeZone: 'Europe/Lisbon' })
  const start = 19 + 12 - Number(hour)
  expect(event).toContain(`DTSTART:${day.replaceAll('-', '')}T${start}3000Z`)
  expect(event).toContain('SUMMARY:Vagar\\, a table for 2')
  // Calendars are often shared, and the link would let anyone cancel.
  expect(event).not.toContain(new URL(page.url()).hash.slice(1))

  await cancelShownBooking(page, request)
  await context.close()
})

test('books and cancels with the keyboard alone', async ({ page, request, isMobile }) => {
  test.skip(isMobile, 'Phones have no Tab key')
  const day = await findDay(request, 3, ['12:00'])
  await page.goto('/reservar')
  await tabTo(page, page.getByRole('radio', { name: '2', exact: true }))
  await page.keyboard.press('ArrowRight')
  await expect(page.getByRole('radio', { name: '3', exact: true })).toBeChecked()

  const { bookingWindow } = await (await request.get('/api/config')).json()
  await tabTo(page, dayIn(page, bookingWindow.firstDate))
  const days = (Date.parse(day) - Date.parse(bookingWindow.firstDate)) / 86_400_000
  for (let week = 0; week < Math.floor(days / 7); week++) await page.keyboard.press('ArrowDown')
  for (let left = days % 7; left > 0; left--) await page.keyboard.press('ArrowRight')
  await expect(dayIn(page, day)).toBeFocused()
  await page.keyboard.press('Enter')

  const noon = page.getByRole('radio', { name: '12:00' })
  await expect(noon).toBeEnabled()
  await tabTo(page, noon)
  await page.keyboard.press('Space')
  await tabTo(page, field(page, 'Nome'))
  await page.keyboard.type('Ana Teclado')
  await tabTo(page, send(page))
  await page.keyboard.press('Enter')

  await expect(h1(page)).toHaveText('A mesa é tua')
  await expect(page.locator('dl')).toContainText('Ana Teclado')
  await expect(page.getByRole('main')).toBeFocused()
  await tabTo(page, page.getByRole('button', { name: 'Cancelar a reserva' }))
  await page.keyboard.press('Enter')
  // The harmless answer comes first.
  await expect(page.getByRole('button', { name: 'Ficar com a mesa' })).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('button', { name: 'Cancelar a reserva' })).toBeFocused()
  await page.keyboard.press('Enter')
  await tabTo(page, page.getByRole('button', { name: 'Sim, cancelar' }))
  await page.keyboard.press('Enter')
  await expect(h1(page)).toHaveText('Reserva cancelada')
  await expect(page.getByRole('main')).toBeFocused()
})

test('two quick presses book one table', async ({ page, request }) => {
  let sent = 0
  await page.route('**/api/bookings', (route) => {
    sent += 1
    return route.continue()
  })
  const day = await findDay(request, 2, ['19:30'])
  await page.goto('/reservar')
  await chooseDay(page, request, day)
  await choose(page, '19:30')
  await send(page).dblclick()
  await expect(h1(page)).toHaveText('A mesa é tua')
  expect(sent).toBe(1)
})

test('says which field is wrong and goes there', async ({ page, request }) => {
  const day = await findDay(request, 2, ['19:30'])
  await page.goto('/reservar')
  await chooseDay(page, request, day)
  await choose(page, '19:30')
  await field(page, 'Nome').fill('123')
  await field(page, 'Telefone').fill('abc')
  await send(page).click()
  await expect(field(page, 'Nome')).toBeFocused()
  await expect(field(page, 'Nome')).toHaveAccessibleDescription(/Escreve um nome/)
  await expect(field(page, 'Telefone')).toHaveAccessibleDescription(/Confirma o número/)

  await field(page, 'Nome').fill('Ana Exemplo')
  await expect(field(page, 'Nome')).not.toHaveAttribute('aria-invalid', 'true')
  await field(page, 'Telefone').fill('+351 900 000 001')
  // The browser accepts this address and the server does not.
  await field(page, 'Email').fill('ana..exemplo@example.com')
  await send(page).click()
  await expect(page.getByRole('alert')).toContainText('Vê os campos acima.')
  await expect(field(page, 'Email')).toHaveAccessibleDescription(/Confirma o endereço/)

  await field(page, 'Email').fill('ana@example.com')
  await send(page).click()
  await expect(h1(page)).toHaveText('A mesa é tua')
})

test('offers other times when the table has just gone', async ({ page, request }) => {
  const day = await findDay(request, 2, ['19:30', '20:30'])
  let gone = false
  await page.route('**/api/bookings', async (route) => {
    if (gone) return route.continue()
    gone = true
    const suggestions = [{ time: '20:30', startsAt: instantOf(day, '20:30') }]
    await route.fulfill({ status: 409, json: { error: 'slot_unavailable', suggestions } })
  })
  await page.route('**/api/availability?*', async (route) => {
    const response = await route.fetch()
    const free = await response.json()
    if (gone) free.slots = free.slots.filter(({ time }: { time: string }) => time !== '19:30')
    await route.fulfill({ json: free })
  })
  await page.goto('/reservar')
  await chooseDay(page, request, day)
  await choose(page, '19:30')
  await field(page, 'Nome').fill('Ana Atrasada')
  await send(page).click()

  const problem = page.getByRole('alert')
  await expect(problem).toContainText('Alguém acabou de ficar com a última mesa a esta hora.')
  await expect(page.getByText('Às 19:30 não há mesa para 2.')).toBeVisible()
  await problem.getByRole('button', { name: '20:30' }).click()
  await expect(problem).toBeEmpty()
  await expect(send(page)).toBeFocused()
  await send(page).click()
  await expect(h1(page)).toHaveText('A mesa é tua')
  await expect(page.getByText(/das 20:30 às 22:00, para 2\.$/)).toBeVisible()
  await expect(page.locator('dl')).toContainText('Ana Atrasada')
})

test('keeps everything when the connection or the server fails', async ({ page, request }) => {
  const day = await findDay(request, 2, ['19:30'])
  await page.goto('/reservar')
  await chooseDay(page, request, day)
  await choose(page, '19:30')
  await field(page, 'Nome').fill('Ana Paciente')

  await page.context().setOffline(true)
  await expect(page.getByText('Estás sem ligação.')).toBeVisible()
  await send(page).click()
  await expect(page.getByRole('alert')).toContainText('Não tivemos resposta.')
  await page.context().setOffline(false)
  await expect(page.getByText('Estás sem ligação.')).toBeHidden()

  await page.route('**/api/bookings', (route) => route.fulfill({ status: 502, body: '<html>' }))
  await send(page).click()
  await expect(page.getByRole('alert')).toContainText('Algo falhou do nosso lado.')
  await page.unroute('**/api/bookings')

  await send(page).click()
  await expect(h1(page)).toHaveText('A mesa é tua')
  await expect(page.locator('dl')).toContainText('Ana Paciente')
})

test('gives up on a server that never answers, and can ask again', async ({ page }) => {
  await page.route('**/api/config', () => new Promise<void>(() => {}))
  await page.goto('/reservar')
  const retry = page.getByRole('button', { name: 'Tentar outra vez' })
  await expect(retry).toBeVisible({ timeout: 15_000 })
  await page.unroute('**/api/config')
  await retry.click()
  await expect(page.getByRole('heading', { name: 'Quantos são?' })).toBeFocused()
})

test('a link that loads ahead without a connection takes nothing away', async ({
  page,
  request,
}) => {
  const day = await findDay(request, 2, ['19:30'])
  await page.goto('/reservar')
  await chooseDay(page, request, day)
  await choose(page, '19:30')
  await field(page, 'Nome').fill('Ana Paciente')

  await page.context().setOffline(true)
  const failed = page.waitForEvent('requestfailed')
  await page.getByRole('link', { name: 'O que guardamos' }).hover()
  await failed
  // A reload would come at once, and end on the error page of the browser.
  await page.waitForTimeout(500)
  await expect(field(page, 'Nome')).toHaveValue('Ana Paciente')
  await page.context().setOffline(false)
})

test('leads from a full day to one with a table', async ({ page, request }) => {
  const day = await findDay(request, 2, ['19:30'])
  await page.route('**/api/availability?*', (route) => {
    const date = new URL(route.request().url()).searchParams.get('date')
    const slots = [{ time: '13:00', startsAt: instantOf(date ?? '', '13:00') }]
    return route.fulfill({
      json: { date, partySize: 2, ...(date === day ? { slots: [], reason: 'fully_booked' } : { slots }) },
    })
  })
  await page.goto('/reservar')
  await chooseDay(page, request, day)
  await expect(page.getByText(/já não há mesa para 2\.$/)).toBeVisible()
  const near = page.getByText('Dias perto com mesa').locator('..').getByRole('button').first()
  const name = (await near.getAttribute('aria-label')) ?? ''
  await near.click()
  await choose(page, '13:00')
  await expect(page.getByText(`Mesa para 2, ${name}, das 13:00 às 14:30.`)).toBeVisible()
})

test('shows the times of the last choice, whatever answers first', async ({ page, request }) => {
  const day = await findDay(request, 4, ['19:30'])
  const { promise: held, resolve: release } = Promise.withResolvers<undefined>()
  await page.route('**/api/availability?*partySize=8*', async (route) => {
    await held
    await route.fulfill({ json: { date: day, partySize: 8, slots: [], reason: 'fully_booked' } })
  })
  await page.goto('/reservar')
  await chooseDay(page, request, day)
  await choose(page, '19:30')
  await choose(page, '8')
  await expect(page.getByText(/^Mesa para \d, .+ às/)).toHaveCount(0)
  await choose(page, '4')
  const table = page.getByText(/^Mesa para 4, .+, das 19:30 às 21:00\.$/)
  await expect(table).toBeVisible()
  const late = page.waitForResponse(/partySize=8/)
  release(undefined)
  await late
  await expect(table).toBeVisible()
  await expect(page.getByRole('radio', { name: '19:30' })).toBeChecked()
})

test('asks larger parties to call, and keeps the choices', async ({ page, request }) => {
  const day = await findDay(request, 2, ['19:30'])
  await page.goto('/reservar')
  await chooseDay(page, request, day)
  await choose(page, '19:30')
  await choose(page, 'Mais')
  await expect(page.getByText('Para mais de 8 juntamos mesas.')).toContainText('+351 000 000 000')
  await expect(send(page).and(page.locator('[inert] *'))).toHaveCount(1)
  await choose(page, '2')
  await expect(page.locator('[inert]')).toHaveCount(0)

  // A look at the menu, and another language.
  await field(page, 'Nome').fill('Ana Curiosa')
  await openNavigation(page)
  await page.getByRole('navigation').getByRole('link', { name: 'Ementa' }).click()
  await expect(h1(page)).toHaveText('Ementa')
  await page.goBack()
  await expect(field(page, 'Nome')).toHaveValue('Ana Curiosa')
  await openNavigation(page)
  await page.getByRole('button', { name: 'English' }).click()
  await expect(page.getByText(/^A table for 2 on .+, from 19:30 to 21:00\.$/)).toBeVisible()
})

test('every step of booking is accessible and fits the screen', async ({ page, request }) => {
  test.slow()
  await page.emulateMedia({ reducedMotion: 'reduce' })
  const day = await findDay(request, 2, ['19:30', '20:30'])
  await page.route('**/api/bookings', (route) => {
    const suggestions = [{ time: '20:30', startsAt: instantOf(day, '20:30') }]
    return route.fulfill({ status: 409, json: { error: 'slot_unavailable', suggestions } })
  })
  await page.goto('/reservar')
  await chooseDay(page, request, day)
  await choose(page, '19:30')
  await field(page, 'Email').fill('ana')
  await send(page).click()
  await expect(field(page, 'Email')).toBeFocused()
  await expectAccessible(page)

  await field(page, 'Email').fill('ana@example.com')
  await send(page).click()
  await expect(page.getByRole('alert').getByRole('button', { name: '20:30' })).toBeVisible()
  await expectAccessible(page)

  await choose(page, 'Mais')
  await expect(page.locator('[inert]')).toHaveCSS('opacity', '0.25')
  await expectAccessible(page)
  await choose(page, '2')
  await page.unroute('**/api/bookings')

  await field(page, 'Nome').fill('Wolfeschlegelsteinhausenbergerdorff'.repeat(3))
  await send(page).click()
  await expect(h1(page)).toHaveText('A mesa é tua')
  await expectAccessible(page)
})

test('the form works on the smallest screen, or at 400% zoom', async ({ page, request }) => {
  await page.setViewportSize({ width: 320, height: 256 })
  const day = await findDay(request, 2, ['19:30'])
  await page.goto('/reservar')
  await chooseDay(page, request, day)
  await choose(page, '19:30')
  await expect(send(page)).toBeVisible()
  await expectToFit(page)
  await send(page).click()
  await expect(h1(page)).toHaveText('A mesa é tua')
})

test('Enter in a field sends the booking', async ({ page, request }) => {
  // The calendar has a hidden button that must not take the Enter key. In the last month it
  // is disabled, and nothing would happen at all.
  await page.goto('/reservar')
  await chooseDay(page, request, await findLastDay(request))
  await page.locator('label').filter({ hasText: /^\d\d:\d\d$/ }).first().click()
  await field(page, 'Nome').press('Enter')
  await expect(h1(page)).toHaveText('A mesa é tua')
})

test('Enter on a choice sends nothing, least of all for a large party', async ({
  page,
  request,
}) => {
  let sent = 0
  await page.route('**/api/bookings', (route) => {
    sent += 1
    return route.abort()
  })
  const day = await findDay(request, 2, ['19:30'])
  await page.goto('/reservar')
  await chooseDay(page, request, day)
  await choose(page, '19:30')
  await expect(send(page)).toBeVisible()
  await page.getByRole('radio', { name: '19:30' }).press('Enter')
  await choose(page, 'Mais')
  await page.getByRole('radio', { name: 'Mais' }).press('Enter')
  await page.waitForTimeout(300)
  expect(sent).toBe(0)
  // The same key does send from a field, so the test above can fail.
  await choose(page, '2')
  await field(page, 'Nome').press('Enter')
  await expect.poll(() => sent).toBe(1)
})

test('trying again after a lost answer books one table', async ({ page, request }) => {
  const day = await findDay(request, 2, ['19:30', '20:30'])
  const codes: string[] = []
  await page.route('**/api/bookings', async (route) => {
    const response = await route.fetch()
    codes.push(((await response.json()) as { code: string }).code)
    // The server has booked, and the visitor never hears of it.
    await (codes.length === 1 ? route.abort() : route.fulfill({ response }))
  })
  // The table that was just booked may have been the last one.
  await page.route('**/api/availability?*', async (route) => {
    const response = await route.fetch()
    const free = await response.json()
    if (codes.length > 0) {
      free.slots = free.slots.filter(({ time }: { time: string }) => time !== '19:30')
    }
    await route.fulfill({ json: free })
  })
  await page.goto('/reservar')
  await chooseDay(page, request, day)
  await choose(page, '19:30')
  await send(page).click()
  await expect(page.getByRole('alert')).toContainText('não reserva uma segunda mesa')
  await expect(page.getByRole('radio', { name: '19:30' })).toBeChecked()

  await send(page).click()
  await expect(h1(page)).toHaveText('A mesa é tua')
  expect(codes).toHaveLength(2)
  expect(codes[1]).toBe(codes[0])
  await expect(page.locator('dl')).toContainText(codes[0] ?? '')
  await expect(page.getByText('O teu primeiro pedido já tinha chegado')).toHaveCount(0)
})

test('still books one table after a look at the menu in between', async ({ page, request }) => {
  const day = await findDay(request, 2, ['19:30'])
  const codes: string[] = []
  await page.route('**/api/bookings', async (route) => {
    const response = await route.fetch()
    codes.push(((await response.json()) as { code: string }).code)
    await (codes.length === 1 ? route.abort() : route.fulfill({ response }))
  })
  await page.goto('/reservar')
  await chooseDay(page, request, day)
  await choose(page, '19:30')
  await send(page).click()
  await expect(page.getByRole('alert')).toContainText('não reserva uma segunda mesa')

  await openNavigation(page)
  await page.getByRole('link', { name: 'Ementa', exact: true }).click()
  await expect(h1(page)).toHaveText('Ementa')
  await page.getByRole('banner').getByRole('link', { name: 'Reservar mesa' }).click()
  await send(page).click()
  await expect(h1(page)).toHaveText('A mesa é tua')
  expect(codes).toEqual([codes[0], codes[0]])
})

test('books a second table, whatever was typed while the first went through', async ({
  page,
  request,
}) => {
  const day = await findDay(request, 2, ['12:30', '19:30'])
  const { promise: held, resolve: release } = Promise.withResolvers<undefined>()
  // The code of the next page takes its time, and the form is still there.
  await page.route(/\/reserva\.tsx\?.*split|\/assets\/reserva-/, async (route) => {
    await held
    await route.continue()
  })
  await page.goto('/reservar')
  await chooseDay(page, request, day)
  await choose(page, '19:30')
  const booked = page.waitForResponse('**/api/bookings')
  await send(page).click()
  await booked
  await field(page, 'Mais alguma coisa?').fill('Junto à parede')
  release(undefined)
  await expect(h1(page)).toHaveText('A mesa é tua')
  const first = page.url()

  await page.getByRole('banner').getByRole('link', { name: 'Reservar mesa' }).click()
  await chooseDay(page, request, day)
  await choose(page, '12:30')
  await send(page).click()
  await expect(h1(page)).toHaveText('A mesa é tua')
  await expect(page.getByText(/das 12:30 às 14:00/)).toBeVisible()
  expect(page.url()).not.toBe(first)
  await cancel(request, new URL(first).hash.slice(1))
})

test('shows that a booking is still on its way after a look at the menu', async ({
  page,
  request,
}) => {
  const day = await findDay(request, 2, ['19:30'])
  const { promise: held, resolve: release } = Promise.withResolvers<undefined>()
  await page.route('**/api/bookings', async (route) => {
    await held
    await route.abort()
  })
  await page.goto('/reservar')
  await chooseDay(page, request, day)
  await choose(page, '19:30')
  await send(page).click()
  await openNavigation(page)
  await page.getByRole('link', { name: 'Ementa', exact: true }).click()
  await page.getByRole('banner').getByRole('link', { name: 'Reservar mesa' }).click()
  await expect(page.getByRole('button', { name: 'A reservar…' })).toBeVisible()
  release(undefined)
  await expect(send(page)).toBeVisible()
})

test('says so when an earlier attempt had already booked something else', async ({
  page,
  request,
}) => {
  const day = await findDay(request, 2, ['19:30', '20:30'])
  let first = true
  await page.route('**/api/bookings', async (route) => {
    const response = await route.fetch()
    await (first ? route.abort() : route.fulfill({ response }))
    first = false
  })
  await page.goto('/reservar')
  await chooseDay(page, request, day)
  await choose(page, '19:30')
  await send(page).click()
  await expect(page.getByRole('alert')).toContainText('Não tivemos resposta.')
  await choose(page, '20:30')
  await send(page).click()
  await expect(h1(page)).toHaveText('A mesa é tua')
  await expect(page.getByText('O teu primeiro pedido já tinha chegado')).toBeVisible()
  await expect(page.getByText(/das 19:30 às 21:00, para 2\.$/)).toBeVisible()
})

test('waits for the times when someone is quicker than they are', async ({ page, request }) => {
  const day = await findDay(request, 4, ['19:30'])
  const { promise: held, resolve: release } = Promise.withResolvers<undefined>()
  await page.route('**/api/availability?*partySize=4*', async (route) => {
    await held
    await route.continue()
  })
  await page.goto('/reservar')
  await chooseDay(page, request, day)
  await choose(page, '19:30')
  await choose(page, '4')
  await send(page).click()
  await expect(page.getByRole('button', { name: 'A reservar…' })).toBeVisible()
  release(undefined)
  await expect(h1(page)).toHaveText('A mesa é tua')
  await expect(page.getByText(/das 19:30 às 21:00, para 4\.$/)).toBeVisible()
})

test('goes to the times when the wanted one turns out to be gone', async ({ page, request }) => {
  const day = await findDay(request, 4, ['19:30', '20:30'])
  const { promise: held, resolve: release } = Promise.withResolvers<undefined>()
  await page.route('**/api/availability?*partySize=4*', async (route) => {
    await held
    const slots = [{ time: '20:30', startsAt: instantOf(day, '20:30') }]
    await route.fulfill({ json: { date: day, partySize: 4, slots } })
  })
  await page.goto('/reservar')
  await chooseDay(page, request, day)
  await choose(page, '19:30')
  await choose(page, '4')
  await send(page).click()
  await expect(page.getByRole('button', { name: 'A reservar…' })).toBeVisible()
  release(undefined)
  await expect(page.getByText('Às 19:30 não há mesa para 4.')).toBeVisible()
  await expect(page.getByRole('heading', { name: 'A que horas?' })).toBeFocused()
  await expect(send(page)).toBeVisible()
})

test('the keyboard goes on at the times after choosing a nearby day', async ({ page, request }) => {
  const day = await findDay(request, 2, ['19:30'])
  await page.route('**/api/availability?*', (route) => {
    const date = new URL(route.request().url()).searchParams.get('date')
    const slots = [{ time: '13:00', startsAt: instantOf(date ?? '', '13:00') }]
    return route.fulfill({
      json: { date, partySize: 2, ...(date === day ? { slots: [], reason: 'fully_booked' } : { slots }) },
    })
  })
  await page.goto('/reservar')
  await chooseDay(page, request, day)
  const near = page.getByText('Dias perto com mesa').locator('..').getByRole('button').first()
  await near.press('Enter')
  await expect(page.getByRole('radio', { name: '13:00' })).toBeEnabled()
  await expect(page.getByRole('heading', { name: 'A que horas?' })).toBeFocused()
  await page.keyboard.press('Tab')
  await expect(page.getByRole('radio', { name: '13:00' })).toBeFocused()
})

test('the focus never stays behind the fixed header', async ({ page, request }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.setViewportSize({ width: 390, height: 844 })
  const day = await findDay(request, 2, ['19:30'])
  await page.goto('/reservar')
  await chooseDay(page, request, day)
  await choose(page, '19:30')
  await send(page).focus()
  const seen: string[] = []
  // Up to the first choice of the page, and not into the header itself.
  while (!(await page.getByRole('radio', { name: '2', exact: true }).evaluate((radio) => radio === document.activeElement))) {
    await page.keyboard.press('Shift+Tab')
    const { name, top } = await page.evaluate(() => {
      const focused = document.activeElement
      // The input of a round choice is invisible, and its label is what people see.
      const box = (focused?.closest('label') ?? focused)?.getBoundingClientRect()
      return { name: focused?.getAttribute('name') ?? focused?.tagName ?? '', top: box?.top ?? 0 }
    })
    seen.push(name)
    expect(top, `${name} is behind the header`).toBeGreaterThanOrEqual(78)
    expect(seen.length).toBeLessThan(20)
  }
  expect(seen).toContain('name')
})

test('says that it failed, also when a field changed meanwhile', async ({ page, request }) => {
  const { promise: held, resolve: release } = Promise.withResolvers<undefined>()
  await page.route('**/api/bookings', async (route) => {
    await held
    await route.fulfill({ status: 500, json: { error: 'internal_error' } })
  })
  const day = await findDay(request, 2, ['19:30'])
  await page.goto('/reservar')
  await chooseDay(page, request, day)
  await choose(page, '19:30')
  await send(page).click()
  await expect(page.getByRole('button', { name: 'A reservar…' })).toBeVisible()
  await field(page, 'Mais alguma coisa? (opcional)').fill('À janela')
  const answer = page.waitForResponse('**/api/bookings')
  release(undefined)
  await answer
  await expect(page.getByRole('alert')).toContainText('Algo falhou', { timeout: 3000 })
})
