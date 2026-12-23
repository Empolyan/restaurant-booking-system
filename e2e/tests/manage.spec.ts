import { expect, test, type APIRequestContext, type Page } from '@playwright/test'
import {
  book,
  cancel,
  change as changeElsewhere,
  cancelShownBooking,
  choose,
  expectAccessible,
  expectToFit,
  findDay,
  h1,
  openNavigation,
  dropRequests,
  prepareFilm,
} from '../helpers.ts'

const change = (page: Page) => page.getByRole('button', { name: 'Mudar a reserva' })
const save = (page: Page) => page.getByRole('button', { name: 'Guardar as mudanças' })
const askToCancel = (page: Page) => page.getByRole('button', { name: 'Cancelar a reserva' })
const yes = (page: Page) => page.getByRole('button', { name: 'Sim, cancelar' })

/** A table for two at 12:30. */
async function bookLunch(request: APIRequestContext, name = 'Ana Exemplo') {
  const date = await findDay(request, 2, ['12:30'])
  return book(request, { date, time: '12:30', partySize: 2, name })
}

/** The heading is already there while the booking loads, and the buttons are not. */
async function open(page: Page, token: string) {
  await page.goto(`/reserva#${token}`)
  await expect(h1(page)).toHaveText('A tua mesa')
  await expect(change(page)).toBeVisible()
}

test.beforeEach(({ page }) => prepareFilm(page))
test.afterEach(({ page }) => dropRequests(page))
test.afterEach(({ page, request }) => cancelShownBooking(page, request))

test('moves a booking to a time that overlaps it', async ({ page, request, isMobile }) => {
  // Only one table is large enough, and the booking itself is on it. The same test for the
  // other screen runs at the same time, so it gets the other service.
  const [time, later, end] = isMobile ? ['12:00', '12:30', '14:30'] : ['19:00', '19:30', '21:30']
  const wish = { date: await findDay(request, 8, [time, later]), time, partySize: 8 }
  await open(page, await book(request, wish))
  await change(page).click()
  await expect(h1(page)).toHaveText('O que muda?')
  await expect(page.getByRole('radio', { name: time })).toBeChecked()
  await choose(page, later)
  await page.getByRole('textbox', { name: 'Mais alguma coisa? (opcional)' }).fill('Uma\nmesa')
  await save(page).click()

  await expect(h1(page)).toHaveText('Está mudado')
  await expect(page.getByRole('main')).toBeFocused()
  await page.reload()
  await expect(page.getByText(`das ${later} às ${end}, para 8.`)).toBeVisible()
  await expect(page.locator('dl')).toContainText('Uma\nmesa')
})

test('leaves a booking as it is', async ({ page, request }) => {
  await open(page, await bookLunch(request))
  await change(page).click()
  await choose(page, '4')
  await page.getByRole('button', { name: 'Deixar como está' }).click()
  await expect(h1(page)).toHaveText('A tua mesa')
  await expect(page.getByText(/das 12:30 às 14:00, para 2\.$/)).toBeVisible()
  // The next try starts from the booking, not from what was given up.
  await change(page).click()
  await expect(page.getByRole('radio', { name: '2', exact: true })).toBeChecked()
  await page.goBack()
  await expect(h1(page)).toHaveText('A tua mesa')
})

test('cancels only after asking', async ({ page, request }) => {
  await open(page, await bookLunch(request))
  await askToCancel(page).click()
  await page.getByRole('button', { name: 'Ficar com a mesa' }).click()
  await expect(page.getByRole('alertdialog')).toBeHidden()
  await expect(h1(page)).toHaveText('A tua mesa')

  await askToCancel(page).click()
  await yes(page).dblclick()
  await expect(h1(page)).toHaveText('Reserva cancelada')
  await page.reload()
  await expect(h1(page)).toHaveText('Reserva cancelada')
  await expect(askToCancel(page)).toHaveCount(0)
  await page.getByRole('main').getByRole('link', { name: 'Reservar mesa' }).click()
  await expect(h1(page)).toHaveText('Quando vens?')
})

test('explains a booking that was cancelled elsewhere', async ({ page, request }) => {
  const token = await bookLunch(request)
  await open(page, token)
  await change(page).click()
  await expect(page.getByRole('radio', { name: '12:30' })).toBeEnabled()
  await cancel(request, token)
  await choose(page, '3')
  await save(page).click()
  await expect(page.getByRole('alert')).toHaveText('Esta reserva já não se pode mudar.')
  await expect(h1(page)).toHaveText('Reserva cancelada')
  await expect(page.getByRole('main')).toBeFocused()
})

test('shows that a booking is already cancelled when someone cancels it again', async ({
  page,
  request,
}) => {
  const token = await bookLunch(request)
  await open(page, token)
  await askToCancel(page).click()
  await cancel(request, token)
  await yes(page).click()
  await expect(page.getByRole('alertdialog')).toBeHidden()
  await expect(h1(page)).toHaveText('Reserva cancelada')
  await expect(askToCancel(page)).toHaveCount(0)
  await expect(page.getByRole('main')).toBeFocused()
})

test('takes the buttons away once it is too late', async ({ page, request }) => {
  const token = await bookLunch(request)
  await open(page, token)
  await askToCancel(page).click()
  // The deadline passes while the question is open.
  await page.route('**/api/bookings/manage/cancel', (route) =>
    route.fulfill({ status: 409, json: { error: 'change_deadline_passed' } }),
  )
  await page.route('**/api/bookings/manage', async (route) => {
    const response = await route.fetch()
    await route.fulfill({ json: { ...(await response.json()), canChange: false } })
  })
  await yes(page).click()
  await expect(page.getByRole('alertdialog')).toBeHidden()
  await expect(page.getByRole('alert')).toContainText('Liga-nos: +351 000 000 000.')
  await expect(h1(page)).toHaveText('A tua mesa')
  await expect(change(page)).toHaveCount(0)
  await expect(askToCancel(page)).toHaveCount(0)
})

test('keeps what was changed elsewhere, and sends only what was changed here', async ({
  page,
  request,
}) => {
  const token = await bookLunch(request)
  await open(page, token)
  await change(page).click()
  await expect(page.getByRole('radio', { name: '12:30' })).toBeEnabled()
  await changeElsewhere(request, token, { notes: 'Junto à parede' })

  const sent = page.waitForRequest((sending) => sending.method() === 'PATCH')
  await page.getByRole('textbox', { name: 'Nome' }).fill('Ana Mudada')
  // Enter does the same as the button.
  await page.getByRole('textbox', { name: 'Nome' }).press('Enter')
  expect((await sent).postDataJSON()).toEqual({ name: 'Ana Mudada' })
  await expect(h1(page)).toHaveText('Está mudado')
  await expect(page.locator('dl')).toContainText('Ana Mudada')
  await expect(page.locator('dl')).toContainText('Junto à parede')
})

test('loads the booking again when nobody knows whether something went through', async ({
  page,
  request,
}) => {
  const token = await bookLunch(request)
  await open(page, token)
  let isDown = true
  await page.route('**/api/bookings/manage**', async (route) => {
    // What is sent arrives, but no answer comes back.
    if (route.request().method() !== 'GET') await route.fetch()
    await (isDown ? route.abort() : route.continue())
  })
  await change(page).click()
  await page.getByRole('textbox', { name: 'Nome' }).fill('Ana Mudada')
  await page.getByRole('textbox', { name: 'Nome' }).press('Enter')
  await expect(page.getByRole('alert')).toContainText('Não tivemos resposta')
  isDown = false
  await page.getByRole('button', { name: 'Deixar como está' }).click()
  await expect(page.locator('dl')).toContainText('Ana Mudada')

  isDown = true
  await askToCancel(page).click()
  await page.getByRole('button', { name: 'Sim, cancelar' }).click()
  await expect(page.getByRole('alertdialog')).toContainText('Não tivemos resposta')
  isDown = false
  await page.getByRole('button', { name: 'Ficar com a mesa' }).click()
  await expect(h1(page)).toHaveText('Reserva cancelada')
})

test('forgets the changes that were given up with the back button', async ({ page, request }) => {
  await open(page, await bookLunch(request))
  await change(page).click()
  const name = page.getByRole('textbox', { name: 'Nome' })
  await name.fill('Ana Indecisa')
  await page.goBack()
  await expect(h1(page)).toHaveText('A tua mesa')
  await page.goForward()
  await expect(name).toHaveValue('Ana Exemplo')
})

test('sends nothing for a large party from the change form', async ({ page, request }) => {
  await open(page, await bookLunch(request))
  await change(page).click()
  let sent = 0
  page.on('request', (sending) => {
    if (sending.method() === 'PATCH') sent += 1
  })
  await choose(page, 'Mais')
  await page.getByRole('radio', { name: 'Mais' }).press('Enter')
  await page.waitForTimeout(300)
  expect(sent).toBe(0)
  await expect(h1(page)).toHaveText('O que muda?')
})

test('nothing closes the question while the booking is being cancelled', async ({
  page,
  request,
}) => {
  await open(page, await bookLunch(request))
  const { promise: held, resolve: release } = Promise.withResolvers<undefined>()
  let sent = 0
  await page.route('**/api/bookings/manage/cancel', async (route) => {
    sent += 1
    await held
    await route.continue()
  })
  await askToCancel(page).click()
  await yes(page).click()
  await expect(page.getByRole('button', { name: 'Ficar com a mesa' })).toBeDisabled()
  await page.keyboard.press('Escape')
  await page.mouse.click(5, 5)
  await yes(page).press('Enter')
  // Longer than the dialog takes to fade.
  await page.waitForTimeout(500)
  await expect(page.getByRole('alertdialog')).toBeVisible()
  expect(sent).toBe(1)
  release(undefined)
  await expect(h1(page)).toHaveText('Reserva cancelada')
})

test('asks to call once it is too late to change', async ({ page, request }) => {
  const token = await bookLunch(request)
  // The deadline passes while the page is open.
  await page.route('**/api/bookings/manage/cancel', (route) =>
    route.fulfill({ status: 409, json: { error: 'change_deadline_passed' } }),
  )
  await open(page, token)
  await askToCancel(page).click()
  await yes(page).click()
  await expect(page.getByRole('alert')).toContainText('Liga-nos: +351 000 000 000.')

  await page.route('**/api/bookings/manage', async (route) => {
    const response = await route.fetch()
    await route.fulfill({ json: { ...(await response.json()), canChange: false } })
  })
  await page.reload()
  await expect(page.getByText('Já é tarde para mudar ou cancelar aqui.')).toBeVisible()
  await expect(change(page)).toHaveCount(0)
  await expect(askToCancel(page)).toHaveCount(0)
})

test('says so when a link leads nowhere, in both languages', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/reserva#nada')
  await expect(h1(page)).toHaveText('Não encontramos esta reserva')
  await expectAccessible(page)
  await openNavigation(page)
  await page.getByRole('button', { name: 'English' }).click()
  await expect(h1(page)).toHaveText('We cannot find this booking')

  await page.goto('/reserva')
  await expect(h1(page)).toHaveText('The link is missing something')
  await page.getByRole('main').getByRole('link', { name: 'Book a table' }).click()
  await expect(h1(page)).toHaveText('When are you coming?')
})

test('a booking that did not load can be asked for again', async ({ page, request }) => {
  const token = await bookLunch(request)
  await page.route('**/api/bookings/manage', (route) => route.fulfill({ status: 503, json: {} }))
  await page.goto(`/reserva#${token}`)
  const retry = page.getByRole('button', { name: 'Tentar outra vez' })
  // The page tries twice more by itself before it gives up.
  await expect(retry).toBeVisible({ timeout: 15_000 })
  await page.unroute('**/api/bookings/manage')
  await retry.click()
  await expect(page.getByText(/das 12:30 às 14:00, para 2\.$/)).toBeVisible()
})

test('every state of a booking is accessible and fits the screen', async ({ page, request }) => {
  test.slow()
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await open(page, await bookLunch(request))
  await expectAccessible(page)

  await change(page).click()
  await expect(page.getByText(/^Mesa para 2, .+, das 12:30 às 14:00\.$/)).toBeVisible()
  await expectAccessible(page)
  await page.goBack()

  await askToCancel(page).click()
  await expect(page.getByRole('alertdialog')).toBeVisible()
  await expectAccessible(page)
  await yes(page).click()
  await expect(h1(page)).toHaveText('Reserva cancelada')
  await expectAccessible(page)
})

test('skipping to the content keeps the booking', async ({ page, request }) => {
  const token = await bookLunch(request)
  await open(page, token)
  await page.getByRole('link', { name: 'Saltar para o conteúdo' }).press('Enter')
  await expect(page.getByRole('main')).toBeFocused()
  await cancel(request, token)
  await expect(page).toHaveURL(`/reserva#${token}`)
})

test('a link that was cut off is unknown, not a lost connection', async ({ page }) => {
  // The way chat apps shorten a long link.
  await page.goto('/reserva#koKc79UbeQhK…')
  await expect(h1(page)).toHaveText('Não encontramos esta reserva')
})

test('changes to one booking do not reach another', async ({ page, request }) => {
  const first = await bookLunch(request, 'Ana Primeira')
  const second = await bookLunch(request, 'Ana Segunda')
  const name = page.getByRole('textbox', { name: 'Nome' })
  await open(page, first)
  await change(page).click()
  await name.fill('Ana Mudada')
  await page.goto(`/reserva#${second}`)
  await expect(page.locator('dl')).toContainText('Ana Segunda')
  await change(page).click()
  await expect(name).toHaveValue('Ana Segunda')
  // Straight from the form of one to the form of the other.
  await name.fill('Ana Trocada')
  await page.evaluate(() => history.go(-2))
  await expect(page).toHaveURL(`/reserva#${first}`)
  await expect(name).toHaveValue('Ana Primeira')
  await cancel(request, second)
})

test('any code fits on the smallest screen', async ({ page, request }) => {
  const token = await bookLunch(request)
  // Codes are random, and one in three is too wide.
  await page.route('**/api/bookings/manage', async (route) => {
    const response = await route.fetch()
    await route.fulfill({ json: { ...(await response.json()), code: 'WWWWWWWW' } })
  })
  await page.setViewportSize({ width: 320, height: 640 })
  await page.goto(`/reserva#${token}`)
  await expect(page.getByText('WWWWWWWW')).toBeVisible()
  await cancel(request, token)
  await expectToFit(page)
})
