import { expect, test } from '@playwright/test'
import { demoSession, emptyDay, message, panel, save } from './staff'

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

test.fail('says at once that a booking cannot be saved offline', async ({ page, context }) => {
  const day = await emptyDay(page)
  await page.goto(`/painel?dia=${day.date}&form=nova&hora=20:00`)
  await page.getByLabel('Nome').fill('Ana Exemplo')
  await expect(page.getByRole('button', { name: /^Automática/ })).toBeVisible()
  await context.setOffline(true)
  await save(page).click()
  await expect(panel(page).getByRole('alert')).toContainText('Sem ligação')
})
