import { expect, test } from '@playwright/test'
import { choose, demoSession, emptyDay, message, panel, returnToTab, save } from './staff'

/**
 * What the dashboard should do and does not do yet. `test.fail` expects these to
 * fail, and complains once they pass. Whoever repairs one turns it into `test`.
 */
test.use({ storageState: demoSession })

test.fail('a double click on "Chegou" seats only one party', async ({ page }) => {
  const day = await emptyDay(page)
  await day.book({ time: '20:00', name: 'Ana Exemplo', tableId: 1 })
  await day.book({ time: '20:00', name: 'Bruno Modelo', tableId: 2 })
  await day.setTime('20:00')
  await page.goto('/painel')
  const box = await page.getByRole('button', { name: 'Chegou A. E.' }).boundingBox()
  if (!box) throw new Error('The button is not on screen')
  const press = () => page.mouse.click(box.x + box.width / 2, box.y + box.height / 2)
  await press()
  // The next party has moved up to where the pointer is.
  await expect(message(page)).toContainText('A. E. chegou')
  await press()
  await page.getByRole('link', { name: 'B. M.' }).click()
  await expect(panel(page)).toContainText('Deve estar a chegar')
})

test.fail('saving a form keeps what a colleague changed meanwhile', async ({ page }) => {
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

test.fail('the demo can move the booking of a visitor with a phone number', async ({ page }) => {
  const day = await emptyDay(page)
  const { id } = await day.book({ time: '20:00', name: 'Ana Exemplo', phone: '+351 900 000 077' })
  await page.goto(`/painel?dia=${day.date}&reserva=${id}&form=mudar`)
  await choose(page, 'Hora', '21:00')
  await save(page).click()
  await expect(message(page)).toContainText('Guardada')
})

test.fail('signing in never leads to another site', async ({ page, baseURL }) => {
  await page.route('https://example.com/**', (route) => route.fulfill({ body: 'Another site' }))
  await page.goto('/painel/entrar?volta=https://example.com/')
  await page.waitForURL((url) => url.pathname !== '/painel/entrar')
  expect(new URL(page.url()).origin).toBe(baseURL)
})

test.fail('an address with a wrong date opens today', async ({ page }) => {
  await page.goto('/painel?dia=2026-02-31')
  await expect(page.getByRole('link', { name: 'Nova reserva' })).toBeVisible()
})

test.fail('says at once that a booking cannot be saved offline', async ({ page, context }) => {
  const day = await emptyDay(page)
  await page.goto(`/painel?dia=${day.date}&form=nova&hora=20:00`)
  await page.getByLabel('Nome').fill('Ana Exemplo')
  await expect(page.getByRole('button', { name: /^Automática/ })).toBeVisible()
  await context.setOffline(true)
  await save(page).click()
  await expect(panel(page).getByRole('alert')).toContainText('Sem ligação')
})
