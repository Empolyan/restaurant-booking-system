import { expect, test, type Page } from '@playwright/test'
import { choose, expectAccessible, h1, openNavigation, prepareFilm } from '../helpers.ts'

const dish = (page: Page, name: string) =>
  page.getByRole('listitem').filter({ has: page.getByRole('heading', { name, exact: true }) })

test.beforeEach(({ page }) => prepareFilm(page))

test('reads the menu in both languages', async ({ page }) => {
  await page.goto('/')
  await openNavigation(page)
  await page.getByRole('navigation').getByRole('link', { name: 'Ementa' }).click()
  await expect(h1(page)).toHaveText('Ementa')
  await expect(page).toHaveTitle('Ementa · Vagar')
  const clams = dish(page, 'Amêijoas com alho e ervas')
  await expect(clams).toContainText(/18\s€/)
  await expect(clams).toContainText('Contém glúten, sulfitos e moluscos.')

  await openNavigation(page)
  await page.getByRole('button', { name: 'English' }).click()
  await expect(h1(page)).toHaveText('Menu')
  await expect(dish(page, 'Clams with garlic and herbs')).toContainText('€18')
  await expect(dish(page, 'Clams with garlic and herbs')).toContainText(
    'Contains gluten, sulphites and molluscs.',
  )
})

test('turns down the light on dishes with an allergen', async ({ page }) => {
  await page.goto('/ementa')
  const [clams, chicken] = ['Amêijoas com alho e ervas', 'Frango com piripíri'].map((name) =>
    dish(page, name).getByRole('heading'),
  )
  const colour = (heading = clams) => heading?.evaluate((element) => getComputedStyle(element).color)
  const lit = await colour()

  await page.getByRole('button', { name: 'Tens alguma alergia?' }).click()
  await choose(page, 'moluscos')
  await expect(page.getByText('Podes pedir 15 de 19.')).toBeVisible()
  await expect.poll(() => colour()).not.toBe(lit)
  expect(await colour(chicken)).toBe(lit)

  await choose(page, 'moluscos')
  await expect(page.getByText('Podes pedir')).toHaveCount(0)
  await expect.poll(() => colour()).toBe(lit)
})

test('leads from the menu to the booking', async ({ page }) => {
  await page.goto('/ementa')
  await page.getByRole('main').getByRole('link', { name: 'Reservar mesa' }).click()
  await expect(h1(page)).toHaveText('Quando vens?')
  await page.goBack()
  await expect(h1(page)).toHaveText('Ementa')
})

test('the menu has no accessibility violations and fits the screen', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/ementa')
  await page.getByRole('button', { name: 'Tens alguma alergia?' }).click()
  await choose(page, 'moluscos')
  await expect(page.getByText('Podes pedir 15 de 19.')).toBeVisible()
  await expectAccessible(page)
})
