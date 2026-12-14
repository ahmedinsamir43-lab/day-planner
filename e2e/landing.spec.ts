import { expect, test } from '@playwright/test'

test('the landing page explains the app and leads into it', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Dein Tag, in Ruhe geplant.')

  await page.getByRole('button', { name: 'en', exact: true }).click()
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Your day, calmly planned.')
  await page.getByText('Where is my data?').click()
  await expect(page.getByText('In the database of your browser')).toBeVisible()

  await page.getByRole('link', { name: 'Plan your day' }).first().click()
  await expect(page).toHaveURL(/\/app\/$/)
  // The language chosen on the landing page carries over.
  await expect(page.getByPlaceholder('Add a task …')).toBeVisible()
})
