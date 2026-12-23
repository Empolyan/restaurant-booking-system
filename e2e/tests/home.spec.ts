import AxeBuilder from '@axe-core/playwright'
import { expect, test } from '@playwright/test'

test('home page reaches the API and switches language', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByRole('status')).toHaveText('Site, servidor e base de dados ligados.')
  await expect(page.locator('html')).toHaveAttribute('lang', 'pt-PT')

  await page.getByRole('button', { name: 'English' }).press('Enter')
  await expect(page.getByRole('status')).toHaveText('Site, server and database are connected.')

  await page.reload()
  await expect(page.locator('html')).toHaveAttribute('lang', 'en')
})

test('home page explains when the API is down', async ({ page }) => {
  await page.route('**/api/health', (route) => route.fulfill({ status: 503, json: {} }))
  await page.goto('/')
  await expect(page.getByRole('status')).toContainText('O servidor não está a responder')
})

test('home page has no accessibility violations', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByRole('status')).toContainText('ligados')
  const { violations } = await new AxeBuilder({ page }).analyze()
  expect(violations).toEqual([])
})

test('home page works when the browser blocks storage', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, 'localStorage', {
      get: () => {
        throw new DOMException('blocked', 'SecurityError')
      },
    })
  })
  await page.goto('/')
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
})
