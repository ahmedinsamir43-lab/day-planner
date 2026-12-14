import { expect, test, type Locator, type Page } from '@playwright/test'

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

/** Picks an element up with the mouse and carries it to a point, without letting go yet. */
async function carry(page: Page, from: Locator, to: { x: number; y: number }) {
  const box = (await from.boundingBox())!
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
  await page.mouse.down()
  await page.mouse.move(box.x + box.width / 2 + 8, box.y + box.height / 2 + 8, { steps: 3 })
  await page.mouse.move(to.x, to.y, { steps: 10 })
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

test('work and private keep their tasks apart, and each can be hidden', async ({ page }) => {
  const space = (name: string) => page.getByRole('group', { name: 'Bereich' }).first().getByRole('button', { name, exact: true })
  await addTasks(page, 'Bericht abgeben')
  await expect(space('Privat')).toHaveAttribute('aria-pressed', 'false')

  // Show private as well, then hide work.
  await space('Privat').click()
  await expect(space('Privat')).toHaveAttribute('aria-pressed', 'true')
  await space('Arbeit').click()
  await expect(space('Arbeit')).toHaveAttribute('aria-pressed', 'false')
  await expect(dayList(page).getByRole('listitem')).toHaveCount(0)
  // Hidden is not gone: the task of the other space stays below, pale, and comes forward under the pointer.
  const pale = page.getByRole('list', { name: 'Arbeit · ausgeblendet' }).getByRole('listitem')
  await expect(pale).toHaveText([/Bericht abgeben/])
  await expect(pale).toHaveCSS('opacity', '0.38')
  await pale.hover()
  await expect(pale).toHaveCSS('opacity', '0.9')
  await addTasks(page, 'Einkaufen')

  await space('Arbeit').click()
  await expect(dayList(page).getByRole('listitem')).toHaveCount(2)
  await space('Privat').click()
  await expect(dayList(page).getByRole('listitem')).toHaveText([/Bericht abgeben/])

  // Hiding the only space on screen shows the other one instead of nothing.
  await space('Arbeit').click()
  await expect(dayList(page).getByRole('listitem')).toHaveText([/Einkaufen/])
  await page.reload()
  await expect(dayList(page).getByRole('listitem')).toHaveText([/Einkaufen/])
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

test('tasks are dragged from the list into the calendar, around what is already there', async ({ page }) => {
  await page.clock.install({ time: new Date(2026, 11, 14, 7, 0) })
  await page.reload()
  await addTasks(page, 'Konzept 1h', 'Mails 30m', 'Anruf')
  await sidebar(page).getByRole('link', { name: 'Kalender', exact: true }).click()

  const shelf = page.getByRole('region', { name: 'Aufgaben' })
  await expect(shelf.getByRole('listitem')).toHaveCount(3)
  const tuesday = page.locator('[data-timeline-day="2026-12-15"]')
  // The point in Tuesday's column at the given hour: the time under the pointer is the one that counts.
  const at = async (hour: number) => {
    const col = (await tuesday.boundingBox())!
    return { x: col.x + col.width / 2, y: col.y + hour * 48 + 2 }
  }

  // Onto a free time: the task lands there, for as long as its estimate says, and moves to that day.
  await carry(page, shelf.getByRole('listitem').filter({ hasText: 'Konzept' }), await at(10))
  await expect(tuesday.locator('[data-drop-preview]')).toContainText('10:00–11:00')
  await page.mouse.up()
  await expect(page.getByRole('button', { name: 'Konzept, 10:00–11:00' })).toBeVisible()
  await expect(shelf.getByRole('listitem')).toHaveCount(2)

  // Onto a taken time: the preview already shows the nearest gap, and that is where it lands.
  await carry(page, shelf.getByRole('listitem').filter({ hasText: 'Mails' }), await at(10.5))
  await expect(tuesday.locator('[data-drop-preview]')).toContainText('11:00–11:30')
  await page.mouse.up()
  await expect(page.getByRole('button', { name: 'Mails, 11:00–11:30' })).toBeVisible()

  // Without dragging: the clock gives a task the next free time.
  await shelf.getByRole('button', { name: 'Nächste freie Zeit für „Anruf“' }).click()
  await expect(shelf.getByRole('status')).toContainText('Heute, 08:00–08:30')
  await expect(page.getByRole('button', { name: 'Anruf, 08:00–08:30' })).toBeVisible()
  await expect(shelf.getByRole('listitem')).toHaveCount(0)

  // The tasks went along to their day.
  await sidebar(page).getByRole('link', { name: 'Heute', exact: true }).click()
  await expect(dayList(page).getByRole('listitem')).toHaveText([/Anruf/])
})

test('a task gets a colour of its own, shown on the card and in the schedule', async ({ page }) => {
  await page.clock.install({ time: new Date(2026, 11, 14, 7, 0) })
  await page.reload()
  await addTasks(page, 'Konzept 1h')
  const card = dayList(page).getByRole('listitem').first()
  await expect(card.locator('[data-task-color]')).toHaveAttribute('data-task-color', '')

  await card.getByRole('button', { name: 'Konzept' }).click()
  const dialog = page.getByRole('dialog', { name: 'Aufgabe', exact: true })
  await expect(dialog.getByRole('radio', { name: 'Keine eigene Farbe' })).toBeChecked()
  // The swatch is what gets clicked; the radio button behind it is only there for keyboards and screen readers.
  const swatch = (name: string) => dialog.locator('label').filter({ has: page.getByRole('radio', { name, exact: true }) })
  await swatch('Farbe 6').click()
  await expect(dialog.getByRole('radio', { name: 'Farbe 6', exact: true })).toBeChecked()
  await dialog.getByRole('button', { name: 'Speichern' }).click()
  await expect(card.locator('[data-task-color]')).toHaveAttribute('data-task-color', '#7b8fc0')

  // The time block of the task wears the colour too, and it survives a reload.
  await page.getByRole('button', { name: 'Timeboxing', exact: true }).click()
  await page.getByRole('button', { name: 'Tag einplanen' }).click()
  const block = page.getByRole('button', { name: 'Konzept, 08:00–09:00' })
  await expect(block).toHaveCSS('border-left-color', 'rgb(123, 143, 192)')
  await page.reload()
  await expect(card.locator('[data-task-color]')).toHaveAttribute('data-task-color', '#7b8fc0')

  // And it can be taken away again.
  await card.getByRole('button', { name: 'Konzept' }).click()
  await swatch('Keine eigene Farbe').click()
  await dialog.getByRole('button', { name: 'Speichern' }).click()
  await expect(card.locator('[data-task-color]')).toHaveAttribute('data-task-color', '')
})

test('a block is given a colour in its dialog: its own, or the one of its task', async ({ page }) => {
  await page.clock.install({ time: new Date(2026, 11, 14, 7, 0) })
  await page.reload()
  await addTasks(page, 'Sport machen 1h')
  await page.getByRole('button', { name: 'Timeboxing', exact: true }).click()
  await page.getByRole('button', { name: 'Tag einplanen' }).click()
  const swatch = (dialog: Locator, name: string) => dialog.locator('label').filter({ has: page.getByRole('radio', { name, exact: true }) })

  // A block of a task: the colour picked here is the task's, so card and block match.
  const taskBlock = page.getByRole('button', { name: 'Sport machen, 08:00–09:00' })
  await taskBlock.press('Enter')
  const edit = page.getByRole('dialog', { name: 'Block bearbeiten' })
  await expect(edit.getByRole('radio', { name: 'Keine eigene Farbe' })).toBeChecked()
  await swatch(edit, 'Farbe 1').click()
  await edit.getByRole('button', { name: 'Speichern' }).click()
  await expect(taskBlock).toHaveCSS('border-left-color', 'rgb(201, 117, 95)')
  await expect(dayList(page).getByRole('listitem').first().locator('[data-task-color]')).toHaveAttribute('data-task-color', '#c9755f')

  // An appointment without a task keeps a colour of its own.
  await sidebar(page).getByRole('link', { name: 'Kalender', exact: true }).click()
  await page.getByRole('button', { name: 'Block', exact: true }).click()
  const create = page.getByRole('dialog', { name: 'Neuer Block' })
  await create.getByRole('button', { name: 'Termin', exact: true }).click()
  await create.getByLabel('Titel').fill('Zahnarzt')
  await swatch(create, 'Farbe 4').click()
  await create.getByRole('button', { name: 'Speichern' }).click()
  const own = page.getByRole('button', { name: /^Zahnarzt, / })
  await expect(own).toHaveCSS('border-left-color', 'rgb(111, 154, 106)')
  await page.reload()
  await expect(own).toHaveCSS('border-left-color', 'rgb(111, 154, 106)')
  await own.press('Enter')
  await expect(edit.getByRole('radio', { name: 'Farbe 4', exact: true })).toBeChecked()
})

test('the duration of a task is picked with a click, and its time box follows', async ({ page }) => {
  await page.clock.install({ time: new Date(2026, 11, 14, 7, 0) })
  await page.reload()
  await addTasks(page, 'Konzept')
  const card = dayList(page).getByRole('listitem').first()
  const duration = card.getByRole('combobox', { name: 'Dauer' })
  await expect(duration).toHaveValue('')

  await duration.selectOption({ label: '45 min' })
  await expect(duration).toHaveValue('45')
  await page.getByRole('button', { name: 'Timeboxing', exact: true }).click()
  await page.getByRole('button', { name: 'Tag einplanen' }).click()
  await expect(page.getByRole('button', { name: 'Konzept, 08:00–08:45' })).toBeVisible()

  // A new duration on the card: the block keeps its start and takes the new length.
  await duration.selectOption({ label: '2 h' })
  await expect(page.getByRole('button', { name: 'Konzept, 08:00–10:00' })).toBeVisible()

  // In the block's own dialog the duration is picked the same way, and the task learns it.
  await page.getByRole('button', { name: 'Konzept, 08:00–10:00' }).press('Enter')
  const dialog = page.getByRole('dialog', { name: 'Block bearbeiten' })
  await expect(dialog.getByRole('group', { name: 'Dauer' }).getByRole('button', { name: '2 h' })).toHaveAttribute('aria-pressed', 'true')
  await dialog.getByRole('group', { name: 'Dauer' }).getByRole('button', { name: '1 h', exact: true }).click()
  await expect(dialog.getByLabel('Bis')).toHaveValue('09:00')
  await dialog.getByLabel('Von').fill('13:00')
  await expect(dialog.getByLabel('Bis')).toHaveValue('14:00')
  await dialog.getByRole('button', { name: 'Speichern' }).click()
  await expect(page.getByRole('button', { name: 'Konzept, 13:00–14:00' })).toBeVisible()
  await expect(duration).toHaveValue('60')
})

test('the shelf beside the calendar adds, edits and ticks tasks', async ({ page }) => {
  await sidebar(page).getByRole('link', { name: 'Kalender', exact: true }).click()
  const shelf = page.getByRole('region', { name: 'Aufgaben' })
  const add = shelf.getByPlaceholder('Neue Aufgabe für den Eingang …')
  await add.fill('Impressum schreiben 45m')
  await add.press('Enter')
  await add.fill('Analytics prüfen')
  await add.press('Enter')
  const rows = shelf.getByRole('listitem')
  await expect(rows).toHaveText([/Impressum schreiben/, /Analytics prüfen/])
  await expect(rows.first().getByRole('combobox', { name: 'Dauer' })).toHaveValue('45')

  // The pencil opens the task with everything it has.
  await rows.first().getByRole('button', { name: '„Impressum schreiben“ bearbeiten' }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByLabel('Titel').fill('Impressum fertig schreiben')
  await dialog.locator('label').filter({ has: page.getByRole('radio', { name: 'Farbe 12', exact: true }) }).click()
  await dialog.getByRole('button', { name: 'Speichern' }).click()
  await expect(rows.first()).toContainText('Impressum fertig schreiben')
  await expect(rows.first()).toHaveCSS('border-left-color', 'rgb(134, 168, 79)')

  // Ticked here, it leaves the shelf.
  await rows.nth(1).getByRole('checkbox', { name: 'Als erledigt abhaken' }).click()
  await expect(rows).toHaveText([/Impressum fertig schreiben/])
})

test('an appointment from Google gets a colour here, for all of its title, and keeps it', async ({ page }) => {
  await page.clock.install({ time: new Date(2026, 11, 14, 7, 0) })
  await page.reload()
  // What a sync would have stored: two events of a series and one other.
  await page.evaluate(
    (events) =>
      new Promise<void>((resolve, reject) => {
        const open = indexedDB.open('dayplanner')
        open.onerror = () => reject(open.error)
        open.onsuccess = () => {
          const tx = open.result.transaction('blocks', 'readwrite')
          for (const e of events) tx.objectStore('blocks').add(e)
          tx.oncomplete = () => resolve()
          tx.onerror = () => reject(tx.error)
        }
      }),
    [
      ['g1', 'Vorlesung', 14, 10],
      ['g2', 'Vorlesung', 16, 10],
      ['g3', 'Mensa', 14, 12],
    ].map(([id, title, day, hour]) => ({ id, taskId: null, title, start: new Date(2026, 11, day as number, hour as number).getTime(), end: new Date(2026, 11, day as number, (hour as number) + 1).getTime(), type: 'external', space: null, source: 'google', externalId: id })),
  )
  // Written past the app, so it has to read its data again.
  await page.reload()
  await sidebar(page).getByRole('link', { name: 'Kalender', exact: true }).click()
  const lectures = page.getByRole('button', { name: /^Vorlesung, / })
  const lunch = page.getByRole('button', { name: /^Mensa, / })
  await expect(lectures).toHaveCount(2)

  await lectures.first().press('Enter')
  const dialog = page.getByRole('dialog', { name: 'Vorlesung' })
  await expect(dialog.getByRole('checkbox')).toBeChecked()
  await dialog.locator('label').filter({ has: page.getByRole('radio', { name: 'Farbe 6', exact: true }) }).click()
  await dialog.getByRole('button', { name: 'Speichern' }).click()
  await expect(lectures.first()).toHaveCSS('border-left-color', 'rgb(123, 143, 192)')
  await expect(lectures.nth(1)).toHaveCSS('border-left-color', 'rgb(123, 143, 192)')
  await expect(lunch).not.toHaveCSS('border-left-color', 'rgb(123, 143, 192)')

  // One event alone, without the others of its title.
  await lunch.press('Enter')
  const one = page.getByRole('dialog', { name: 'Mensa' })
  await one.getByRole('checkbox').uncheck()
  await one.locator('label').filter({ has: page.getByRole('radio', { name: 'Farbe 9', exact: true }) }).click()
  await one.getByRole('button', { name: 'Speichern' }).click()
  await expect(lunch).toHaveCSS('border-left-color', 'rgb(181, 82, 74)')
  await page.reload()
  await expect(lunch).toHaveCSS('border-left-color', 'rgb(181, 82, 74)')
  await expect(lectures.first()).toHaveCSS('border-left-color', 'rgb(123, 143, 192)')
})

test('a block is moved to work or private afterwards, and the hidden one stays pale in the calendar', async ({ page }) => {
  await page.clock.install({ time: new Date(2026, 11, 14, 7, 0) })
  await page.reload()
  await addTasks(page, 'Sport machen 1h')
  await sidebar(page).getByRole('link', { name: 'Kalender', exact: true }).click()
  const shelf = page.getByRole('region', { name: 'Aufgaben' })
  await shelf.getByRole('button', { name: /Nächste freie Zeit/ }).click()
  const block = page.getByRole('button', { name: /^Sport machen, / })
  await expect(block).not.toHaveAttribute('data-faded', '')

  // The task was created under work; in the block's dialog it moves to private.
  await block.press('Enter')
  const edit = page.getByRole('dialog', { name: 'Block bearbeiten' })
  const area = edit.getByRole('group', { name: 'Bereich' })
  await expect(area.getByRole('button', { name: 'Arbeit' })).toHaveAttribute('aria-pressed', 'true')
  await area.getByRole('button', { name: 'Privat' }).click()
  await edit.getByRole('button', { name: 'Speichern' }).click()
  // Only work is on screen: the block is still there, pale.
  await expect(block).toHaveAttribute('data-faded', '')
  await expect(block).toHaveCSS('opacity', '0.38')

  // With private shown as well it is back in full.
  await page.getByRole('group', { name: 'Bereich' }).first().getByRole('button', { name: 'Privat', exact: true }).click()
  await expect(block).not.toHaveAttribute('data-faded', '')
})

test('what lies behind the now-line is hatched, in the day and in the week calendar', async ({ page }) => {
  await page.clock.install({ time: new Date(2026, 11, 14, 7, 0) })
  await page.reload()
  await addTasks(page, 'Konzept 1h', 'Mails 30m')
  await page.getByRole('button', { name: 'Timeboxing', exact: true }).click()
  await page.getByRole('button', { name: 'Tag einplanen' }).click()
  const first = page.getByRole('button', { name: /^Konzept, 08:00–09:00/ })
  const second = page.getByRole('button', { name: /^Mails, 09:00–09:30/ })
  await expect(first).not.toHaveAttribute('data-past', '')
  await expect(page.locator('[data-now-line]')).toHaveCount(1)

  // Ten past nine in the page (the test's clock starts at eight there): the first block is over, the second is running.
  await page.clock.fastForward('01:10:00')
  await expect(first).toHaveAttribute('data-past', '')
  await expect(first).toHaveClass(/hatch-done/)
  await expect(first).toHaveAccessibleName('Konzept, 08:00–09:00, vorbei')
  await expect(second).not.toHaveAttribute('data-past', '')

  await sidebar(page).getByRole('link', { name: 'Kalender', exact: true }).click()
  await expect(first).toHaveClass(/hatch-done/)
  await expect(second).not.toHaveClass(/hatch-done/)
  await expect(page.locator('[data-now-line]')).toHaveCount(1)
})

test('a task dropped on the appointments gets the next free time', async ({ page }) => {
  await page.clock.install({ time: new Date(2026, 11, 14, 7, 0) })
  await page.reload()
  await addTasks(page, 'Konzept 1h', 'Mails 30m')
  const agenda = page.getByRole('region', { name: 'Termine' })
  const middle = async () => {
    const box = (await agenda.boundingBox())!
    return { x: box.x + box.width / 2, y: box.y + box.height / 2 }
  }
  const handle = (title: string) => dayList(page).getByRole('listitem').filter({ hasText: title }).getByRole('button', { name: 'Verschieben' })

  await carry(page, handle('Konzept'), await middle())
  await expect(agenda.getByText('Hier loslassen: nächste freie Zeit')).toBeVisible()
  await page.mouse.up()
  await expect(agenda).toContainText('08:00–09:00')

  await carry(page, handle('Mails'), await middle())
  await page.mouse.up()
  await expect(agenda).toContainText('09:00–09:30')
  await expect(dayList(page).getByRole('listitem').filter({ hasText: 'Mails' })).toContainText('09:00–09:30')
})

test('a pasted screenshot is read and becomes a task with day and time', async ({ page, context }) => {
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

  const dialog = page.getByRole('dialog', { name: 'Übertragen' })
  await expect(dialog.getByText('1 Eintrag erkannt')).toBeVisible({ timeout: 60_000 })
  await expect(dialog.getByLabel('Titel')).toHaveValue('Angebot an Meier schicken')
  await expect(dialog.getByLabel('Tag')).toHaveValue('2026-12-18')
  await expect(dialog.getByLabel('Beginn')).toHaveValue('14:30')
  await expect(dialog.getByLabel('Art')).toHaveValue('task')
  await dialog.getByRole('button', { name: '1 Eintrag übernehmen' }).click()

  await page.getByRole('button', { name: /^Freitag, 18\. Dezember/ }).click()
  await expect(dayList(page).getByRole('listitem')).toHaveText([/Angebot an Meier schicken/])
})

test('pasted calendar text is brought over as appointments and tasks', async ({ page }) => {
  await page.clock.install({ time: new Date(2026, 11, 14, 10, 0) })
  await page.reload()
  await expect(quickAdd(page)).toBeVisible()

  const text = ['Dienstag, 15. Dezember 2026', '09:00 – 09:30 Standup', 'Kundentermin Keller', '10:00 - 11:30', 'Angebot fertig schreiben und abschicken'].join('\n')
  await page.evaluate((t) => {
    const data = new DataTransfer()
    data.setData('text/plain', t)
    window.dispatchEvent(new ClipboardEvent('paste', { clipboardData: data, cancelable: true }))
  }, text)

  const dialog = page.getByRole('dialog', { name: 'Übertragen' })
  await expect(dialog.getByText('3 Einträge erkannt')).toBeVisible()
  const rows = dialog.getByRole('list', { name: 'Erkannte Einträge' }).getByRole('listitem')
  await expect(rows.nth(1).getByLabel('Titel')).toHaveValue('Kundentermin Keller')
  await expect(rows.nth(1).getByLabel('Beginn')).toHaveValue('10:00')
  await expect(rows.nth(1).getByLabel('Ende')).toHaveValue('11:30')
  await expect(rows.nth(1).getByLabel('Art')).toHaveValue('event')
  await expect(rows.nth(2).getByLabel('Art')).toHaveValue('task')
  await dialog.getByRole('button', { name: '3 Einträge übernehmen' }).click()

  await page.getByRole('button', { name: /^Dienstag, 15\. Dezember/ }).click()
  const agenda = page.getByRole('region', { name: 'Termine' })
  await expect(agenda.getByRole('button')).toHaveText([/Termin hinzufügen|^$/, /09:00–09:30\s*Standup/, /10:00–11:30\s*Kundentermin Keller/])
  await expect(dayList(page).getByRole('listitem')).toHaveText([/Angebot fertig schreiben und abschicken/])

  // Pasted again, the appointments are recognised as already there.
  await page.evaluate((t) => {
    const data = new DataTransfer()
    data.setData('text/plain', t)
    window.dispatchEvent(new ClipboardEvent('paste', { clipboardData: data, cancelable: true }))
  }, text)
  await expect(dialog.getByText('Abgewählte Termine stehen schon im Kalender.')).toBeVisible()
  await expect(dialog.getByRole('button', { name: '1 Eintrag übernehmen' })).toBeVisible()
})

test('a calendar file brings its appointments over, series included', async ({ page }) => {
  await page.clock.install({ time: new Date(2026, 11, 14, 10, 0) })
  await page.reload()
  await expect(quickAdd(page)).toBeVisible()

  const ics = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'BEGIN:VEVENT', 'DTSTART:20261214T150000', 'DTEND:20261214T160000', 'SUMMARY:Budgetrunde', 'END:VEVENT', 'BEGIN:VEVENT', 'DTSTART:20261208T090000', 'DTEND:20261208T093000', 'SUMMARY:Jour fixe', 'RRULE:FREQ=WEEKLY;COUNT=3', 'END:VEVENT', 'END:VCALENDAR'].join('\r\n')
  await page.getByRole('button', { name: 'Übertragen', exact: true }).click()
  const dialog = page.getByRole('dialog', { name: 'Übertragen' })
  await dialog.locator('input[type=file]').setInputFiles({ name: 'kalender.ics', mimeType: 'text/calendar', buffer: Buffer.from(ics) })
  await expect(dialog.getByText('4 Einträge erkannt')).toBeVisible()
  await dialog.getByRole('button', { name: '4 Einträge übernehmen' }).click()

  const agenda = page.getByRole('region', { name: 'Termine' })
  await expect(agenda.getByText('Budgetrunde')).toBeVisible()
  await page.getByRole('button', { name: /^Dienstag, 15\. Dezember/ }).click()
  await expect(agenda.getByText('Jour fixe')).toBeVisible()
})

test('a collection holds entries with columns, a link and a file', async ({ page }) => {
  await sidebar(page).getByRole('link', { name: 'Rubriken', exact: true }).click()
  await page.getByRole('button', { name: 'Neue Rubrik' }).first().click()
  const create = page.getByRole('dialog', { name: 'Neue Rubrik' })
  await create.getByRole('button', { name: 'Rezepte' }).click()
  await expect(create.getByLabel('Name')).toHaveValue('Rezepte')
  await create.getByRole('button', { name: 'Anlegen' }).click()
  await expect(page.getByRole('heading', { name: 'Rezepte', level: 1 })).toBeVisible()

  await page.getByLabel('Neuer Eintrag').fill('One-Pot-Pasta')
  await page.getByLabel('Neuer Eintrag').press('Enter')
  const row = page.getByRole('row', { name: /One-Pot-Pasta/ })
  await row.getByRole('button', { name: 'One-Pot-Pasta' }).click()

  const entry = page.getByRole('dialog', { name: 'Rezepte' })
  await entry.getByLabel('Art', { exact: true }).fill('Vegan')
  await entry.getByRole('button', { name: '4 Sterne' }).click()
  await entry.getByLabel('Link').fill('chefkoch.de/one-pot-pasta')
  await entry.getByLabel('Datei hinzufügen').setInputFiles({ name: 'pasta.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4 test') })
  await expect(entry.getByRole('button', { name: 'pasta.pdf', exact: true })).toBeVisible()
  await entry.getByLabel('Notiz').fill('Mehr Knoblauch')
  await entry.getByRole('button', { name: 'Speichern' }).click()

  await expect(row.getByText('Vegan')).toBeVisible()
  await expect(row.getByRole('button', { name: '4 Sterne' })).toHaveAttribute('aria-pressed', 'true')
  await expect(row.getByRole('link', { name: 'chefkoch.de' })).toHaveAttribute('href', 'https://chefkoch.de/one-pot-pasta')
  await expect(row.getByText('1 Datei')).toBeAttached()
  await row.getByRole('checkbox', { name: 'Gekocht' }).click()

  // A column of one's own, and everything is still there after a reload.
  await page.getByRole('button', { name: 'Spalte hinzufügen' }).click()
  const column = page.getByRole('dialog', { name: 'Spalte hinzufügen' })
  await column.getByLabel('Name').fill('Portionen')
  await column.getByLabel('Art').selectOption('number')
  await column.getByRole('button', { name: 'Hinzufügen' }).click()
  await expect(page.getByRole('columnheader', { name: 'Portionen' })).toBeVisible()

  await page.reload()
  await expect(row.getByRole('checkbox', { name: 'Gekocht' })).toBeChecked()
  await expect(row.getByText('Vegan')).toBeVisible()
  await expect(page.getByRole('button', { name: /^Vegan/ })).toBeVisible()
})

test('the day screen can be arranged, per way of working', async ({ page }) => {
  await page.clock.install({ time: new Date(2026, 11, 17, 10, 0) })
  await page.reload()
  await page.getByRole('button', { name: 'Beispieldaten laden' }).click()
  await expect(page.getByRole('region', { name: 'Eingang' })).toBeVisible()

  await page.getByRole('button', { name: 'Tagesansicht anpassen' }).click()
  const panel = page.getByRole('region', { name: 'Tagesansicht anpassen' })
  await panel.getByRole('button', { name: 'Eingang ausblenden' }).click()
  await panel.getByRole('button', { name: 'Bücher' }).click()
  await panel.getByLabel('Kennzahlen').click()
  await expect(panel.getByLabel('Kennzahlen')).not.toBeChecked()
  await expect(panel.getByRole('button', { name: 'Aufgaben ausblenden' })).toBeDisabled()
  await panel.getByRole('button', { name: 'Fertig' }).click()

  await expect(page.getByRole('region', { name: 'Eingang' })).toHaveCount(0)
  await expect(page.getByText('Noch geplant')).toHaveCount(0)
  const books = page.getByRole('region', { name: /^Bücher/ })
  await expect(books.getByRole('button', { name: /Atomic Habits/ })).toBeVisible()
  await books.getByLabel('Bücher: Neuer Eintrag').fill('Die 1%-Methode')
  await books.getByLabel('Bücher: Neuer Eintrag').press('Enter')
  await expect(books.getByRole('button', { name: /Die 1%-Methode/ })).toBeVisible()

  // Timeboxing keeps its own arrangement; the list keeps the changed one after a reload.
  await page.getByRole('button', { name: 'Timeboxing', exact: true }).click()
  await expect(page.getByRole('region', { name: /^Bücher/ })).toHaveCount(0)
  await expect(page.getByText('Noch geplant')).toBeVisible()
  await page.getByRole('button', { name: 'Liste', exact: true }).click()
  await expect(page.getByRole('region', { name: /^Bücher/ })).toBeVisible()
  await page.reload()
  await expect(page.getByRole('region', { name: /^Bücher/ })).toBeVisible()
  await expect(page.getByRole('region', { name: 'Eingang' })).toHaveCount(0)

  await page.getByRole('button', { name: 'Tagesansicht anpassen' }).click()
  await panel.getByRole('button', { name: 'Zurücksetzen' }).click()
  await expect(page.getByRole('region', { name: 'Eingang' })).toBeVisible()
  await expect(page.getByRole('region', { name: /^Bücher/ })).toHaveCount(0)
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

test('example data is loaded next to own tasks and removed again without touching them', async ({ page }) => {
  await addTasks(page, 'Eigene Aufgabe')
  await page.getByRole('button', { name: 'Einstellungen' }).first().click()
  const settings = page.getByRole('dialog')
  await settings.getByRole('button', { name: 'Beispieldaten laden' }).click()
  await expect(settings.getByRole('button', { name: 'Beispieldaten entfernen' })).toBeVisible()
  await expect(dayList(page).getByRole('listitem').filter({ hasText: 'Eigene Aufgabe' })).toHaveCount(1)
  await expect(dayList(page).getByRole('listitem').filter({ hasText: 'Reisekosten einreichen' })).toHaveCount(1)

  page.once('dialog', (d) => void d.accept())
  await settings.getByRole('button', { name: 'Beispieldaten entfernen' }).click()
  await expect(settings.getByRole('button', { name: 'Beispieldaten laden' })).toBeVisible()
  await expect(dayList(page).getByRole('listitem')).toHaveText([/Eigene Aufgabe/])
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
