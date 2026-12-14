import { expect, test, type Page } from '@playwright/test'

const quickAdd = (page: Page) => page.getByPlaceholder('Aufgabe hinzufügen …')
const dayList = (page: Page) => page.getByRole('list', { name: 'Aufgaben' })
const sidebar = (page: Page) => page.getByRole('navigation', { name: 'Hauptnavigation' }).first()

async function addTasks(page: Page, ...lines: string[]) {
  for (const line of lines) {
    await quickAdd(page).fill(line)
    await quickAdd(page).press('Enter')
  }
  await expect(dayList(page).getByRole('listitem')).toHaveCount(lines.length)
}

test.beforeEach(async ({ page }) => {
  await page.goto('/app/')
  await expect(quickAdd(page)).toBeVisible()
})

test('quick add reads the duration, and a ticked task moves to done', async ({ page }) => {
  await addTasks(page, 'Angebot schreiben 1h', 'Wäsche 30m')
  const first = dayList(page).getByRole('listitem').first()
  await expect(first).toContainText('Angebot schreiben')
  await expect(first).toContainText('1 h')

  await first.getByRole('checkbox', { name: 'Als erledigt abhaken' }).click()
  await expect(dayList(page).getByRole('listitem')).toHaveCount(1)
  await expect(page.getByRole('heading', { name: 'Erledigt (1)' })).toBeVisible()
})

test('a running timer survives a reload, and only one runs at a time', async ({ page }) => {
  await addTasks(page, 'Erste', 'Zweite')
  const items = dayList(page).getByRole('listitem')
  await items.nth(0).getByRole('button', { name: 'Timer starten' }).click()
  await expect(items.nth(0).getByRole('button', { name: 'Timer anhalten' })).toBeVisible()

  await page.reload()
  await expect(items.nth(0).getByRole('button', { name: 'Timer anhalten' })).toBeVisible()

  await items.nth(1).getByRole('button', { name: 'Timer starten' }).click()
  await expect(items.nth(1).getByRole('button', { name: 'Timer anhalten' })).toBeVisible()
  await expect(items.nth(0).getByRole('button', { name: 'Timer starten' })).toBeVisible()
})

test('the keyboard reaches the important things', async ({ page }) => {
  await addTasks(page, 'Per Tastatur')
  await page.locator('body').click({ position: { x: 700, y: 880 } })

  await sidebar(page).getByRole('link', { name: 'Woche', exact: true }).click()
  await expect(page).toHaveURL(/\/app\/plan\/$/)
  await page.keyboard.press('n')
  await expect(page).toHaveURL(/\/app\/$/)
  await expect(quickAdd(page)).toBeFocused()
  await page.keyboard.press('Escape')

  await page.keyboard.press('Control+k')
  const palette = page.getByRole('combobox', { name: 'Befehlspalette' })
  await palette.fill('Rückblick')
  await palette.press('Enter')
  await expect(page).toHaveURL(/\/app\/review\/$/)

  await page.keyboard.press('f')
  await expect(page).toHaveURL(/\/app\/focus\/$/)
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Per Tastatur')
  await page.keyboard.press('Control+Enter')
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Für heute ist nichts mehr offen')
})

test('work and private keep their tasks apart', async ({ page }) => {
  await addTasks(page, 'Bericht abgeben')
  await page.getByRole('button', { name: 'Privat', exact: true }).first().click()
  await expect(dayList(page).getByRole('listitem')).toHaveCount(0)
  await addTasks(page, 'Einkaufen')

  await page.getByRole('button', { name: 'Arbeit', exact: true }).first().click()
  await expect(dayList(page).getByRole('listitem')).toHaveText([/Bericht abgeben/])
  await page.getByRole('button', { name: 'Alle', exact: true }).first().click()
  await expect(dayList(page).getByRole('listitem')).toHaveCount(2)
})

test('timeboxing gives the tasks of the day a time', async ({ page }) => {
  // Early in the morning, so the whole working day is still free.
  await page.clock.install({ time: new Date(2026, 11, 14, 7, 0) })
  await page.reload()
  await addTasks(page, 'Konzept 1h', 'Mails 30m')

  await page.getByRole('button', { name: 'Timeboxing', exact: true }).click()
  await page.getByRole('button', { name: 'Tag einplanen' }).click()
  await expect(page.getByRole('button', { name: 'Konzept, 08:00–09:00' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Mails, 09:00–09:30' })).toBeVisible()
  await expect(dayList(page).getByRole('listitem').first()).toContainText('08:00–09:00')

  // The way of working is remembered.
  await page.reload()
  await expect(page.getByRole('button', { name: 'Timeboxing', exact: true })).toHaveAttribute('aria-pressed', 'true')
})

test('a pasted screenshot becomes a task with day and time', async ({ page, context }) => {
  test.slow()
  await page.clock.install({ time: new Date(2026, 11, 14, 10, 0) })
  await page.reload()
  await expect(quickAdd(page)).toBeVisible()

  // A stand-in for a screenshot: a small page with text, photographed.
  const shot = await context.newPage()
  await shot.setViewportSize({ width: 640, height: 200 })
  await shot.setContent('<body style="margin:0;padding:28px;background:#fff;color:#111;font:22px Arial"><b style="font-size:28px">Angebot an Meier schicken</b><p>Bitte bis Freitag um 14:30 Uhr erledigen.</p></body>')
  const png = (await shot.screenshot()).toString('base64')
  await shot.close()

  await page.evaluate((b64) => {
    const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0))
    const data = new DataTransfer()
    data.items.add(new File([bytes], 'shot.png', { type: 'image/png' }))
    window.dispatchEvent(new ClipboardEvent('paste', { clipboardData: data, cancelable: true }))
  }, png)

  const dialog = page.getByRole('dialog', { name: 'Aufgabe aus Screenshot' })
  await expect(dialog.getByText('Text erkannt')).toBeVisible({ timeout: 60_000 })
  await expect(dialog.getByLabel('Titel')).toHaveValue('Angebot an Meier schicken')
  await expect(dialog.getByLabel('Tag', { exact: false }).first()).toHaveValue('2026-12-18')
  await expect(dialog.getByLabel('Uhrzeit', { exact: false })).toHaveValue('14:30')
  await dialog.getByRole('button', { name: 'Aufgabe anlegen' }).click()

  await page.getByRole('button', { name: /^Freitag, 18\. Dezember/ }).click()
  await expect(dayList(page).getByRole('listitem')).toHaveText([/Angebot an Meier schicken/])
})

test('example data fills the week and the review', async ({ page }) => {
  await page.clock.install({ time: new Date(2026, 11, 17, 10, 0) })
  await page.reload()
  await page.getByRole('button', { name: 'Beispieldaten laden' }).click()
  await expect(dayList(page).getByRole('listitem')).not.toHaveCount(0)

  await sidebar(page).getByRole('link', { name: 'Rückblick', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Erfasste Zeit pro Tag' })).toBeVisible()
  await expect(page.getByRole('button', { name: /^Montag: Arbeit/ })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Das hast du erledigt' })).toBeVisible()
  await expect(page.getByText('Texte für die Startseite')).toBeVisible()
})

test('the app opens without a connection after the first visit', async ({ page, context }) => {
  await addTasks(page, 'Auch offline da')
  await page.evaluate(() => navigator.serviceWorker.ready)
  await page.waitForFunction(() => navigator.serviceWorker.controller !== null)

  await context.setOffline(true)
  await page.reload()
  await expect(dayList(page).getByRole('listitem')).toHaveText([/Auch offline da/])
  await page.goto('/app/calendar/')
  await expect(page.getByRole('button', { name: 'Diese Woche' })).toBeVisible()
})
