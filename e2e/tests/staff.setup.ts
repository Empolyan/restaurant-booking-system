import { expect, test } from '@playwright/test'
import { demoSession } from './staff'

test('sign in to the demo', async ({ page }) => {
  await page.goto('/painel/entrar')
  await page.getByRole('button', { name: 'Entrar na demo' }).click()
  await expect(page.getByRole('button', { name: 'Sair' })).toBeVisible()
  await page.context().storageState({ path: demoSession })
})
