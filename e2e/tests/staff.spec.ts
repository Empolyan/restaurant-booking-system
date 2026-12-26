import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Locator, type Page } from '@playwright/test'
import { dropRequests } from '../helpers.ts'
import { choose, demoSession, emptyDay, message, panel, returnToTab, save } from './staff'

const h1 = (page: Page) => page.getByRole('heading', { level: 1 })
const list = (page: Page, name: string) =>
  page.locator('section').filter({ has: page.getByRole('heading', { name }) })
/** People, day, time and table in one line, above the button that saves. */
const formSummary = (page: Page) => panel(page).locator('form p').last()

const stopClock = async (page: Page) =>
  page.clock.pauseAt(await page.evaluate(() => Date.now()))

/**
 * Presses the place of a button twice, the second time when something else is
 * there. The time in the browser stands still meanwhile, so that a busy machine
 * does not make the second press look like one of its own.
 */
async function pressTwice(page: Page, button: Locator, isChanged: () => Promise<boolean>) {
  const box = await button.boundingBox()
  if (!box) throw new Error('The button is not on screen')
  const [x, y] = [box.x + box.width / 2, box.y + box.height / 2]
  const { hasTouch } = test.info().project.use
  const press = () => (hasTouch ? page.touchscreen.tap(x, y) : page.mouse.click(x, y))
  await stopClock(page)
  await press()
  // The answer of the API takes real time, and showing it takes a little of the other.
  await expect(async () => {
    await page.clock.runFor(5)
    expect(await isChanged()).toBe(true)
  }).toPass({ intervals: [50] })
  await press()
  await page.clock.resume()
}

async function checkScreen(page: Page) {
  const { violations } = await new AxeBuilder({ page }).analyze()
  expect(violations, page.url()).toEqual([])
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)
  expect(overflow, page.url()).toBe(0)
}

test.afterEach(({ page }) => dropRequests(page))

test.describe('at the door', () => {
  test.use({ storageState: { cookies: [], origins: [] } })

  test('leads to the sign-in, into the demo, back to the address and out', async ({ page }) => {
    await page.goto('/painel?vista=sala&dia=2031-03-14')
    await expect(h1(page)).toHaveText('Bom serviço')
    await page.getByRole('button', { name: 'Entrar na demo' }).click()

    await expect(h1(page)).toHaveText('Sexta, 14 de março de 2031', { ignoreCase: true })
    await expect(page.getByRole('region', { name: 'Sala' })).toBeVisible()

    await page.getByRole('button', { name: 'Sair' }).click()
    await expect(h1(page)).toHaveText('Bom serviço')
    await page.goto('/painel')
    await expect(h1(page)).toHaveText('Bom serviço')
  })

  test('explains a wrong password and keeps the email', async ({ page }) => {
    await page.goto('/painel/entrar')
    await page.getByRole('button', { name: 'Entrar', exact: true }).click()
    await expect(page.getByLabel('Email')).toBeFocused()
    await expect(page.getByText('Escreve o email da tua conta.')).toBeVisible()

    await page.getByLabel('Email').fill('nobody@example.com')
    await page.getByLabel('Palavra-passe').fill('wrong')
    await page.getByLabel('Palavra-passe').press('Enter')
    await expect(page.getByRole('alert')).toHaveText(
      'O email ou a palavra-passe não estão certos.',
    )
    await expect(page.getByLabel('Email')).toHaveValue('nobody@example.com')
  })

  test('says when there were too many attempts', async ({ page }) => {
    await page.route('**/api/staff/demo', (route) =>
      route.fulfill({ status: 429, json: { error: 'too_many_requests', message: '' } }),
    )
    await page.goto('/painel/entrar')
    await page.getByRole('button', { name: 'Entrar na demo' }).click()
    await expect(page.getByRole('alert')).toContainText('Espera um minuto')
  })
})

test.describe('during service', () => {
  test.use({ storageState: demoSession })

  test('adds a booking', async ({ page }) => {
    const day = await emptyDay(page)
    await page.goto(`/painel?dia=${day.date}`)
    await page.getByRole('link', { name: 'Nova reserva' }).click()
    await choose(page, 'Pessoas', '4')
    await save(page).click()
    await expect(panel(page).getByRole('status')).toHaveText('Escolhe uma hora.')
    await choose(page, 'Hora', '20:00')
    await save(page).click()
    await expect(page.getByLabel('Nome')).toBeFocused()

    await page.getByLabel('Nome').fill('Ana Exemplo')
    await save(page).click()
    await expect(message(page)).toContainText('Guardada: mesa 7')
    await expect(panel(page)).toContainText('20:00 às 21:30')
    expect(await day.bookings()).toMatchObject([
      { time: '20:00', partySize: 4, tableId: 7, status: 'confirmed' },
    ])

    await page.goBack()
    await expect(panel(page)).toBeHidden()
    await expect(list(page, 'Jantar').getByRole('link', { name: 'A. E.' })).toBeVisible()
  })

  test('changes a booking and moves it to another table', async ({ page }) => {
    const day = await emptyDay(page)
    const { id } = await day.book({ time: '20:00', name: 'Ana Exemplo', tableId: 1 })
    await page.goto(`/painel?dia=${day.date}&reserva=${id}`)
    await page.getByRole('link', { name: 'Mudar reserva' }).click()
    await choose(page, 'Pessoas', '3')
    await choose(page, 'Hora', '21:00')
    await page.getByRole('button', { name: /^Automática: mesa 7/ }).click()
    await page.getByRole('option', { name: 'Mesa 9, 4 lugares' }).click()
    await expect(formSummary(page)).toContainText('21:00, mesa 9')
    await save(page).click()

    await expect(message(page)).toContainText('Guardada: mesa 9')
    expect(await day.bookings()).toMatchObject([{ id, time: '21:00', partySize: 3, tableId: 9 }])
  })

  test('saving a form keeps what a colleague changed meanwhile', async ({ page }) => {
    const day = await emptyDay(page)
    const { id } = await day.book({ time: '20:00', name: 'Ana Exemplo', tableId: 7 })
    await page.goto(`/painel?dia=${day.date}&reserva=${id}&form=mudar`)
    await choose(page, 'Hora', '21:00')
    await day.change(id, { partySize: 4 })
    const renewed = page.waitForResponse('**/api/staff/day?*')
    await returnToTab(page)
    await renewed
    await save(page).click()
    await expect(message(page)).toContainText('Guardada')
    expect(await day.bookings()).toMatchObject([{ time: '21:00', partySize: 4 }])
  })

  test('the demo can move the booking of a visitor with a phone number', async ({ page }) => {
    const day = await emptyDay(page)
    const { id } = await day.book({ time: '20:00', name: 'Ana Exemplo', phone: '+351 900 000 077' })
    await page.goto(`/painel?dia=${day.date}&reserva=${id}&form=mudar`)
    await choose(page, 'Hora', '21:00')
    await save(page).click()
    await expect(message(page)).toContainText('Guardada')
  })

  test.describe('when a colleague is faster than the form', () => {
    test('keeps it after a cancellation, and saves once the booking is back', async ({ page }) => {
      const day = await emptyDay(page)
      const { id } = await day.book({ time: '20:00', name: 'Ana Exemplo', tableId: 7 })
      await page.goto(`/painel?dia=${day.date}&reserva=${id}&form=mudar`)
      await choose(page, 'Hora', '21:00')
      await day.setStatus(id, 'cancelled')
      await returnToTab(page)

      await expect(panel(page).getByRole('alert')).toContainText('alguém cancelou esta reserva')
      await expect(page.getByRole('radio', { name: '21:00' })).toBeChecked()
      // The demo cannot see the contact, so it cannot make a new booking of it.
      await expect(save(page)).toBeHidden()
      await panel(page).getByRole('button', { name: 'Repor reserva' }).click()
      await save(page).click()
      await expect(message(page)).toContainText('Guardada: mesa 7')
      expect(await day.bookings()).toMatchObject([{ id, status: 'confirmed', time: '21:00' }])
    })

    test('saves a cancelled booking as a new one', async ({ page }) => {
      const day = await emptyDay(page)
      const { id } = await day.book({ time: '20:00', name: 'Ana Exemplo', tableId: 7 })
      // As the team sees it.
      await page.route('**/api/staff/day?*', async (route) => {
        const response = await route.fetch()
        const seen = (await response.json()) as { bookings: object[] }
        const bookings = seen.bookings.map((it) => ({ ...it, contactHidden: false, phone: null }))
        await route.fulfill({ response, json: { ...seen, bookings } })
      })
      await page.goto(`/painel?dia=${day.date}&reserva=${id}&form=mudar`)
      await page.getByLabel('Nome').fill('Ana Modelo')
      await day.setStatus(id, 'cancelled')
      await returnToTab(page)

      await page.getByRole('button', { name: 'Guardar como nova' }).click()
      await expect(message(page)).toContainText('Guardada: mesa 1')
      expect(await day.bookings()).toMatchObject([
        { status: 'confirmed', time: '20:00', name: 'A. M.' },
        { id, status: 'cancelled' },
      ])
    })

    test('shows the time that a colleague changed, and keeps the rest', async ({ page }) => {
      const day = await emptyDay(page)
      const { id } = await day.book({ time: '20:00', name: 'Ana Exemplo', tableId: 7 })
      await page.goto(`/painel?dia=${day.date}&reserva=${id}&form=mudar`)
      await choose(page, 'Pessoas', '4')
      await day.change(id, { time: '21:00' })
      await returnToTab(page)

      await expect(panel(page).getByRole('alert')).toContainText('alguém mudou esta reserva')
      await expect(formSummary(page)).toContainText('4 pessoas')
      await expect(formSummary(page)).toContainText('21:00')
      await save(page).click()
      await expect(message(page)).toContainText('21:00')
      expect(await day.bookings()).toMatchObject([{ id, time: '21:00', partySize: 4 }])
    })

    test('brings a booking back that moved to another day', async ({ page }) => {
      const day = await emptyDay(page)
      const other = await emptyDay(page)
      const { id } = await day.book({ time: '20:00', name: 'Ana Exemplo', tableId: 7 })
      await page.goto(`/painel?dia=${day.date}&reserva=${id}&form=mudar`)
      await choose(page, 'Pessoas', '3')
      await day.change(id, { date: other.date, time: '12:30' })
      await returnToTab(page)

      await expect(panel(page).getByRole('alert')).toContainText('para outro dia')
      await save(page).click()
      await expect(message(page)).toContainText('Guardada')
      expect(await day.bookings()).toMatchObject([{ id, time: '20:00', partySize: 3 }])
      expect(await other.bookings()).toEqual([])
    })
  })

  test('seats guests, cancels a booking and takes both back', async ({ page }) => {
    const day = await emptyDay(page)
    await day.book({ time: '20:00', name: 'Ana Exemplo' })
    await day.setTime('19:50')
    await page.goto('/painel')
    await page.getByRole('button', { name: 'Chegou A. E.' }).click()
    await expect(message(page)).toContainText('A. E. chegou')
    await expect(list(page, 'À mesa').getByText('À mesa até às 21:30')).toBeVisible()

    await page.getByRole('button', { name: 'Anular' }).click()
    await expect(message(page)).toContainText('A. E. volta a estar por chegar')

    await list(page, 'Por chegar').getByRole('link', { name: 'A. E.' }).click()
    await panel(page).getByRole('button', { name: 'Cancelar reserva' }).click()
    await expect(message(page)).toContainText('Reserva de A. E. cancelada')
    await expect(panel(page)).toContainText('Cancelada')
    await page.getByRole('button', { name: 'Anular' }).click()
    await expect(message(page)).toContainText('A. E. volta a estar por chegar')
    await expect(panel(page)).toContainText('Daqui a 10 min')
    expect(await day.bookings()).toMatchObject([{ status: 'confirmed' }])
  })

  test('takes a second press on "Chegou" or "Saiu" as part of the first', async ({ page }) => {
    const day = await emptyDay(page)
    const book = async (time: string, status: string) => {
      for (const [i, name] of ['Ana Exemplo', 'Bruno Modelo', 'Carla Inventada'].entries()) {
        const { id } = await day.book({ time, name, tableId: i + 1 })
        if (status === 'seated') await day.setStatus(id, status)
      }
    }
    await book('19:00', 'seated')
    await day.setTime('20:40')
    await page.goto('/painel')
    const seated = list(page, 'À mesa')
    await pressTwice(page, page.getByRole('button', { name: 'Saiu A. E.' }), () =>
      seated.getByRole('link', { name: 'A. E.' }).isHidden(),
    )
    // Another row does not have to wait.
    await page.getByRole('button', { name: 'Saiu C. I.' }).click()
    // Not the message: the answer to the first press can come last.
    const statuses = async () => (await day.bookings()).map(({ status }) => status)
    await expect.poll(statuses).toEqual(['completed', 'seated', 'completed'])

    await book('21:00', 'confirmed')
    await returnToTab(page)
    const coming = list(page, 'Por chegar')
    await pressTwice(page, page.getByRole('button', { name: 'Chegou A. E.' }), () =>
      coming.getByRole('link', { name: 'A. E.' }).isHidden(),
    )
    await page.getByRole('button', { name: 'Chegou C. I.' }).click()
    await expect
      .poll(async () => (await statuses()).slice(3))
      .toEqual(['seated', 'confirmed', 'seated'])
  })

  test('does not go two steps at once in the details', async ({ page }) => {
    const day = await emptyDay(page)
    const { id } = await day.book({ time: '20:00', name: 'Ana Exemplo' })
    await day.setTime('20:00')
    await page.goto(`/painel?reserva=${id}`)
    await pressTwice(page, panel(page).getByRole('button', { name: 'Chegou' }), () =>
      panel(page).getByRole('button', { name: 'Saiu' }).isVisible(),
    )
    await panel(page).getByRole('button', { name: 'Fechar' }).click()
    await expect(panel(page)).toBeHidden()
    expect(await day.bookings()).toMatchObject([{ status: 'seated' }])
  })

  test('does not confirm for good with one double press of a key', async ({ page }) => {
    const day = await emptyDay(page)
    const { id } = await day.book({ time: '20:00', name: 'Ana Exemplo' })
    await day.setTime('22:00')
    await page.goto(`/painel?reserva=${id}`)
    await panel(page).getByRole('button', { name: 'Faltou' }).focus()
    await stopClock(page)
    await page.keyboard.press('Enter')
    const question = panel(page).getByRole('group', { name: /não dá para anular/ })
    await expect(question.getByRole('button', { name: 'Faltou' })).toBeFocused()
    await page.keyboard.press('Enter')
    await page.clock.resume()
    // Whoever goes on to another button means it.
    await page.keyboard.press('Tab')
    await page.keyboard.press('Enter')
    await expect(question).toBeHidden()
    expect(await day.bookings()).toMatchObject([{ status: 'confirmed' }])
  })

  test('cannot take back a cancellation when the table has new guests', async ({ page }) => {
    const day = await emptyDay(page)
    const { id } = await day.book({ time: '20:00', name: 'Ana Exemplo', tableId: 3 })
    await page.goto(`/painel?dia=${day.date}&reserva=${id}`)
    await panel(page).getByRole('button', { name: 'Cancelar reserva' }).click()
    await expect(page.getByRole('button', { name: 'Anular' })).toBeVisible()
    await day.book({ time: '20:30', name: 'Bruno Modelo', tableId: 3 })
    await page.getByRole('button', { name: 'Anular' }).click()
    await expect(message(page)).toContainText('Esta mesa já é de outros')
    await expect(panel(page)).toContainText('Cancelada')
  })

  test('keeps the form when someone else takes the table first', async ({ page }) => {
    const day = await emptyDay(page)
    // What is on screen stays old until the form is sent.
    let isOld = false
    await page.route('**/api/staff/day?*', (route) => (isOld ? route.abort() : route.continue()))
    await page.route('**/api/staff/bookings', (route) => {
      isOld = false
      return route.continue()
    })
    await page.goto(`/painel?dia=${day.date}&form=nova&mesa=5&hora=20:00`)
    await expect(formSummary(page)).toContainText('mesa 5')
    await page.getByLabel('Nome').fill('Ana Exemplo')
    isOld = true
    await day.book({ time: '20:00', name: 'Bruno Modelo', tableId: 5 })
    await save(page).click()

    await expect(panel(page).getByRole('alert')).toHaveText(
      'Esta mesa está ocupada a esta hora. Escolhe outra.',
    )
    await expect(page.getByLabel('Nome')).toHaveValue('Ana Exemplo')
    await expect(formSummary(page)).toContainText('mesa 1')
    await save(page).click()
    await expect(message(page)).toContainText('Guardada: mesa 1')
  })

  test('offers other tables and times when the wish is impossible', async ({ page }) => {
    const day = await emptyDay(page)
    await day.book({ time: '20:00', partySize: 8, name: 'Ana Exemplo' })
    await page.goto(`/painel?dia=${day.date}&form=nova&mesa=5&hora=20:00`)
    await choose(page, 'Pessoas', '6')
    await expect(panel(page).getByRole('status')).toContainText('A mesa 5 não serve')
    await expect(formSummary(page)).toContainText('mesa 12')

    await choose(page, 'Pessoas', '8')
    await expect(panel(page).getByRole('status')).toHaveText(
      'Às 20:00 não há mesa livre para 8 pessoas.',
    )
    await expect(page.getByRole('radio', { name: '20:00' })).toBeDisabled()
    await expect(page.getByRole('radio', { name: '12:00' })).toBeEnabled()
  })

  test('marks the list as current on phones, also in place of the timeline', async ({
    page,
    isMobile,
  }) => {
    await page.goto('/painel?vista=linha')
    const current = page.getByRole('link', { name: isMobile ? 'Lista' : 'Linha do dia' })
    await expect(current).toHaveAttribute('aria-current', 'page')
  })

  test('hides who made a booking', async ({ page }) => {
    const day = await emptyDay(page)
    const { id } = await day.book({
      time: '20:00',
      name: 'Teresa Visitante',
      phone: '+351 900 000 077',
      email: 'teresa@example.com',
      notes: 'Aniversário surpresa',
    })
    const answers = page.waitForResponse('**/api/staff/day?*')
    await page.goto(`/painel?dia=${day.date}&reserva=${id}`)
    const secrets = /Teresa|Visitante|000 077|teresa@|surpresa/
    expect(await (await answers).text()).not.toMatch(secrets)
    await expect(panel(page).getByRole('heading', { name: 'T. V.' })).toBeVisible()
    await expect(panel(page)).toContainText('Tem notas, que a demo não mostra')
    await expect(panel(page)).toContainText('••• ••• •••')
    await expect(page.locator('body')).not.toContainText(secrets)

    await page.getByRole('link', { name: 'Mudar reserva' }).click()
    await expect(panel(page)).toContainText('por isso ficam como estão')
    await expect(page.getByLabel('Nome')).toHaveCount(0)
  })

  test('keeps a half-written booking when the session ends', async ({ page, context }) => {
    const day = await emptyDay(page)
    const { cookies } = await context.storageState()
    await page.goto(`/painel?dia=${day.date}&form=nova&hora=20:00`)
    await page.getByLabel('Nome').fill('Ana Exemplo')
    await expect(formSummary(page)).toContainText('mesa 1')
    // As after signing out in another tab. The session of the other tests stays.
    await context.clearCookies()
    await save(page).click()

    const signIn = page.getByRole('dialog', { name: 'A sessão terminou' })
    await expect(signIn).toBeVisible()
    await page.route('**/api/staff/demo', async (route) => {
      await context.addCookies(cookies)
      await route.fulfill({ json: { name: 'Demo', role: 'demo' } })
    })
    await signIn.getByRole('button', { name: 'Entrar na demo' }).click()
    await expect(signIn).toBeHidden()
    await expect(page.getByLabel('Nome')).toHaveValue('Ana Exemplo')
    await expect(panel(page)).not.toContainText('A sessão terminou')
    await save(page).click()
    await expect(message(page)).toContainText('Guardada')
  })

  test('asks before a half-written booking is lost', async ({ page }) => {
    const day = await emptyDay(page)
    await page.goto(`/painel?dia=${day.date}`)
    await page.getByRole('link', { name: 'Nova reserva' }).click()
    await page.getByLabel('Nome').fill('Ana Exemplo')
    await page.goBack()
    const question = page.getByRole('alertdialog', { name: 'Sair sem guardar?' })
    await question.getByRole('button', { name: 'Continuar a escrever' }).click()
    await expect(page.getByLabel('Nome')).toHaveValue('Ana Exemplo')

    await page.goBack()
    await question.getByRole('button', { name: 'Sair' }).click()
    await expect(panel(page)).toBeHidden()
    expect(await day.bookings()).toEqual([])
  })

  test('shows since when the day is old while there is no connection', async ({ page }) => {
    const day = await emptyDay(page)
    await day.book({ time: '20:00', name: 'Ana Exemplo' })
    await day.setTime('19:40')
    await page.goto('/painel')
    const guest = page.getByRole('link', { name: 'A. E.' })
    await expect(guest).toBeVisible()
    await page.route('**/api/staff/**', (route) => route.abort())
    await returnToTab(page)
    await expect(page.getByText('Sem ligação. O dia estava assim às 19:40.')).toBeVisible()
    await expect(guest).toBeVisible()

    await page.getByRole('button', { name: 'Chegou A. E.' }).click()
    await expect(message(page)).toContainText('Sem ligação ao sistema do restaurante.')
    await expect(list(page, 'Por chegar').getByRole('link', { name: 'A. E.' })).toBeVisible()
  })

  test('stops asking when nobody touches the demo for long, and says so', async ({ page }) => {
    const day = await emptyDay(page)
    await page.clock.install()
    await page.goto(`/painel?dia=${day.date}`)
    // The jump of the clock would give up on a first request that is still on its way.
    await expect(page.getByText('Ainda sem reservas').first()).toBeVisible()
    let asked = 0
    await page.route('**/api/staff/day?*', async (route) => {
      asked += 1
      await route.continue()
    })
    await page.clock.runFor('31:00')
    await expect(page.getByText('Em pausa. O dia estava assim às')).toBeVisible()
    asked = 0
    await page.clock.runFor('05:00')
    expect(asked).toBe(0)

    await day.book({ time: '20:00', name: 'Ana Exemplo' })
    await page.keyboard.press('Shift')
    await expect(page.getByRole('link', { name: 'A. E.' })).toBeVisible()
    await expect(page.getByText('Em pausa')).toHaveCount(0)
  })

  test('signing in never leads to another site', async ({ page, baseURL }) => {
    await page.route('https://example.com/**', (route) => route.fulfill({ body: 'Another site' }))
    await page.goto('/painel/entrar?volta=https://example.com/')
    await page.waitForURL((url) => url.pathname !== '/painel/entrar')
    expect(new URL(page.url()).origin).toBe(baseURL)
  })

  test('says at once that a booking cannot be saved offline', async ({ page, context }) => {
    const day = await emptyDay(page)
    await page.goto(`/painel?dia=${day.date}&form=nova&hora=20:00`)
    await page.getByLabel('Nome').fill('Ana Exemplo')
    await expect(page.getByRole('button', { name: /^Automática/ })).toBeVisible()
    await context.setOffline(true)
    await save(page).click()
    await expect(panel(page).getByRole('alert')).toContainText('Sem ligação')
  })

  test('does not seat guests offline, neither now nor later', async ({ page, context }) => {
    const day = await emptyDay(page)
    await day.book({ time: '20:00', name: 'Ana Exemplo', tableId: 1 })
    await day.book({ time: '20:00', name: 'Bruno Modelo', tableId: 2 })
    await day.setTime('20:00')
    await page.goto('/painel')
    const coming = list(page, 'Por chegar')
    await expect(coming.getByRole('link', { name: 'B. M.' })).toBeVisible()
    await context.setOffline(true)
    await page.getByRole('button', { name: 'Chegou A. E.' }).click()
    await expect(message(page)).toContainText('Sem ligação')
    await page.getByRole('button', { name: 'Chegou B. M.' }).click()
    await expect(coming.getByRole('link')).toHaveCount(2)

    const renewed = page.waitForResponse('**/api/staff/day?*')
    await context.setOffline(false)
    await returnToTab(page)
    await renewed
    await expect(coming.getByRole('link')).toHaveCount(2)
    expect(await day.bookings()).toMatchObject([{ status: 'confirmed' }, { status: 'confirmed' }])
  })

  test('an address with a wrong date opens today', async ({ page }) => {
    await page.goto('/painel?dia=2026-02-31')
    await expect(page.getByRole('link', { name: 'Nova reserva' })).toBeVisible()
  })

  test('says that the restaurant is closed, and books the next open day', async ({ page }) => {
    const monday = await emptyDay(page, false)
    await monday.setTime('10:00')
    await page.goto('/painel')
    await expect(page.getByRole('main')).toContainText('Neste dia o restaurante está fechado.')
    await page.getByRole('link', { name: 'Nova reserva' }).click()
    await expect(formSummary(page)).toContainText('2 pessoas, terça')
  })

  test('works in English and remembers it', async ({ page }) => {
    const day = await emptyDay(page)
    await day.book({ time: '20:00', name: 'Ana Exemplo' })
    await day.setTime('20:15')
    await page.goto('/painel')
    await expect(page.getByText('Atrasada 15 min')).toBeVisible()
    await page.getByRole('button', { name: 'English' }).click()
    await expect(page.getByText('15 min late')).toBeVisible()
    await page.reload()
    await expect(page.locator('html')).toHaveAttribute('lang', 'en')
    await page.getByRole('link', { name: 'New booking' }).click()
    await expect(page.getByRole('button', { name: 'Save booking' })).toBeVisible()
  })

  test('books from the timeline with the keyboard alone', async ({ page, isMobile }) => {
    test.skip(isMobile, 'Phones show the list instead of the timeline')
    const day = await emptyDay(page)
    await page.goto(`/painel?dia=${day.date}&vista=linha`)
    const press = async (...keys: string[]) => {
      for (const key of keys) await page.keyboard.press(key)
    }
    const row = page.getByRole('toolbar', { name: 'Mesa 1', exact: true })
    await expect(row).toBeVisible()
    await page.getByRole('link', { name: 'Nova reserva', exact: true }).focus()
    await press('Tab', 'ArrowRight', 'ArrowRight')
    const gap = row.getByRole('link', { name: 'Nova reserva às 12:30' })
    await expect(gap).toBeFocused()
    await press('Enter')
    await expect(page.getByRole('radio', { name: '2', exact: true })).toBeFocused()
    // One, two, then the people, the three parts of the day, the calendar, the time and the table.
    await press('1', 'Tab', 'Tab', 'Tab', 'Tab', 'Tab', 'Tab', 'Tab')
    await expect(page.getByLabel('Nome')).toBeFocused()
    await page.keyboard.type('Ana Exemplo')
    await press('Enter')
    await expect(message(page)).toContainText('Guardada: mesa 1')
    await press('Escape')
    await expect(panel(page)).toBeHidden()
    expect(await day.bookings()).toMatchObject([{ time: '12:30', partySize: 1, tableId: 1 }])
  })

  test.describe('far from Lisbon', () => {
    test.use({ timezoneId: 'Pacific/Auckland' })

    test('follows the clock of the restaurant', async ({ page }) => {
      const day = await emptyDay(page)
      const late = await day.book({ time: '20:00', name: 'Ana Exemplo', tableId: 1 })
      const over = await day.book({ time: '19:00', name: 'Bruno Modelo', tableId: 2 })
      await day.setStatus(over.id, 'seated')
      await day.setTime('20:40')
      await page.goto('/painel')
      await expect(list(page, 'À mesa')).toContainText('Passou da hora há 10 min')
      await expect(list(page, 'Por chegar')).toContainText('Atrasada 40 min')
      await day.change(late.id, { time: '20:30' })
      await returnToTab(page)
      await expect(list(page, 'Por chegar')).toContainText('Atrasada 10 min')

      await day.setTime('23:59')
      const title = await h1(page).innerText()
      await page.clock.setFixedTime(await page.evaluate(() => Date.now() + 60_000))
      await expect(h1(page)).not.toHaveText(title)
    })
  })

  test('has no accessibility violations and fits the screen', async ({ page, isMobile }) => {
    test.slow()
    const day = await emptyDay(page)
    const book = async (name: string, tableId: number, time: string, status?: string) => {
      const { id } = await day.book({ name, tableId, time, notes: 'Cadeira de bebé' })
      if (status) await day.setStatus(id, status)
      return id
    }
    const over = await book('Ana Exemplo', 1, '19:00', 'seated')
    await book('Bruno Modelo', 2, '20:30')
    await book('Carla Inventada', 7, '20:00', 'seated')
    await book('Duarte Modelo', 8, '20:00', 'no_show')
    await book('Emma Sample', 12, '21:00')
    await day.setTime('20:47')
    await page.emulateMedia({ reducedMotion: 'reduce' })

    const screens = [
      '',
      '?vista=sala',
      '?vista=sala&momento=20:00',
      `?reserva=${over}`,
      '?mesa=5',
      '?form=nova&mesa=5&hora=21:00',
      `?form=mudar&reserva=${over}`,
      ...(isMobile ? [] : ['?vista=linha']),
    ]
    for (const screen of screens) {
      await page.goto(`/painel${screen}`)
      await expect(page.getByRole('main')).toContainText('A. E.')
      if (/reserva|mesa|form/.test(screen)) {
        await expect(panel(page).getByRole('heading', { level: 2 })).toBeVisible()
      }
      await checkScreen(page)
    }
  })
})

test('the sign-in has no accessibility violations and fits the screen', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/painel/entrar')
  await expect(h1(page)).toBeVisible()
  await checkScreen(page)
})
