import { addDays, atMinutes } from './dates'
import { PROJECT_COLORS, type CalendarBlock, type Collection, type FieldType, type FieldValue, type ISODate, type Item, type Language, type Project, type Space, type Task, type TimeEntry } from './types'

export interface DemoData {
  projects: Project[]
  tasks: Task[]
  timeEntries: TimeEntry[]
  blocks: CalendarBlock[]
  collections: Collection[]
  items: Item[]
}

type Text = [de: string, en: string]

/** A small, believable week to look around in: two work projects and a private one, tasks for the
    coming days, a few finished ones with tracked time, and some appointments. Deterministic, so
    the same day always gives the same data. */
export function demoData(today: ISODate, lang: Language): DemoData {
  const tx = (t: Text) => t[lang === 'de' ? 0 : 1]
  const projects: Project[] = []
  const tasks: Task[] = []
  const timeEntries: TimeEntry[] = []
  const blocks: CalendarBlock[] = []
  const created = atMinutes(addDays(today, -7), 8 * 60)

  const project = (key: string, title: Text, description: Text, color: number, space: Space) => {
    projects.push({ id: `demo-p-${key}`, title: tx(title), description: tx(description), color: PROJECT_COLORS[color], status: 'active', space, createdAt: created + projects.length, doneAt: null })
    return `demo-p-${key}`
  }
  const web = project('web', ['Website-Relaunch', 'Website relaunch'], ['Neue Startseite bis Ende des Monats', 'New home page by the end of the month'], 1, 'work')
  const report = project('report', ['Quartalsbericht', 'Quarterly report'], ['Zahlen, Text, Abstimmung', 'Numbers, text, sign-off'], 5, 'work')
  const flat = project('flat', ['Umzug', 'Moving house'], ['Alles rund um die neue Wohnung', 'Everything about the new flat'], 3, 'private')

  const spaceOf = (projectId: string | null, fallback: Space): Space => projects.find((p) => p.id === projectId)?.space ?? fallback
  /** `day`: offset from today, or null for the inbox. `done`: minutes after midnight it was ticked off. */
  const task = (title: Text, day: number | null, projectId: string | null, estimateMin: number | null, opts: { space?: Space; done?: number; note?: Text } = {}) => {
    const id = `demo-t-${tasks.length}`
    const plannedFor = day === null ? null : addDays(today, day)
    tasks.push({
      id,
      projectId,
      space: spaceOf(projectId, opts.space ?? 'work'),
      title: tx(title),
      note: opts.note ? tx(opts.note) : '',
      estimateMin,
      status: opts.done !== undefined ? 'done' : 'open',
      sortIndex: tasks.length + 1,
      plannedFor,
      doneAt: opts.done !== undefined && plannedFor ? atMinutes(plannedFor, opts.done) : null,
      createdAt: created + tasks.length,
    })
    return id
  }
  const track = (taskId: string, day: number, fromMin: number, minutes: number) => {
    const start = atMinutes(addDays(today, day), fromMin)
    timeEntries.push({ id: `demo-e-${timeEntries.length}`, taskId, start, end: start + minutes * 60_000 })
  }
  const block = (title: Text, day: number, fromMin: number, minutes: number, opts: { taskId?: string; space?: Space | null } = {}) => {
    const start = atMinutes(addDays(today, day), fromMin)
    blocks.push({ id: `demo-b-${blocks.length}`, taskId: opts.taskId ?? null, title: tx(title), start, end: start + minutes * 60_000, type: opts.taskId ? 'planned' : 'external', space: opts.space ?? null, source: 'local', externalId: null })
  }

  // The days behind: finished work with tracked time, so the review has something to show.
  const past: Array<[Text, string | null, number, number, number, Space?]> = [
    [['Angebot für Fotos einholen', 'Get a quote for the photos'], web, -3, 9 * 60, 50],
    [['Zahlen aus dem Vertrieb sammeln', 'Collect the sales numbers'], report, -3, 10 * 60 + 30, 95],
    [['Umzugskartons besorgen', 'Get moving boxes'], flat, -3, 18 * 60, 40],
    [['Seitenstruktur skizzieren', 'Sketch the page structure'], web, -2, 9 * 60 + 15, 110],
    [['Rückfragen zum Budget klären', 'Clarify the budget questions'], report, -2, 14 * 60, 45],
    [['Texte für die Startseite', 'Copy for the home page'], web, -1, 8 * 60 + 45, 130],
    [['Diagramme für den Bericht', 'Charts for the report'], report, -1, 13 * 60 + 30, 80],
    [['Nachsendeauftrag stellen', 'Set up mail forwarding'], flat, -1, 19 * 60, 25],
    [['Wocheneinkauf', 'Weekly shopping'], null, -1, 17 * 60 + 30, 45, 'private'],
  ]
  for (const [title, projectId, day, from, minutes, space] of past) {
    track(task(title, day, projectId, null, { space, done: from + minutes }), day, from, minutes)
  }

  // Today: one thing done, the rest waiting, two of them boxed.
  track(task(['Posteingang leeren', 'Clear the inbox'], 0, null, 20, { done: 8 * 60 + 40 }), 0, 8 * 60 + 15, 25)
  const draft = task(['Entwurf der Startseite überarbeiten', 'Revise the home page draft'], 0, web, 90)
  const summary = task(['Zusammenfassung für den Bericht schreiben', 'Write the summary for the report'], 0, report, 60)
  task(['Feedback an die Agentur schicken', 'Send feedback to the agency'], 0, web, 30)
  task(['Reisekosten einreichen', 'File travel expenses'], 0, null, 15)
  task(['Internetanschluss ummelden', 'Move the internet contract'], 0, flat, 20)
  task(['Laufen gehen', 'Go for a run'], 0, null, 45, { space: 'private' })
  block(['Entwurf der Startseite überarbeiten', 'Revise the home page draft'], 0, 9 * 60 + 30, 90, { taskId: draft })
  block(['Zusammenfassung für den Bericht schreiben', 'Write the summary for the report'], 0, 14 * 60, 60, { taskId: summary })
  block(['Team-Runde', 'Team meeting'], 0, 11 * 60 + 30, 45, { space: 'work' })
  block(['Mittagessen mit Jana', 'Lunch with Jana'], 0, 12 * 60 + 30, 60, { space: 'private' })

  // The days ahead.
  task(['Bilder auswählen', 'Choose the images'], 1, web, 45)
  task(['Bericht Korrektur lesen', 'Proofread the report'], 1, report, 60)
  task(['Übergabetermin mit dem Vermieter', 'Handover with the landlord'], 1, flat, 30)
  task(['Testseite veröffentlichen', 'Publish the test page'], 2, web, 40)
  task(['Bericht abgeben', 'Hand in the report'], 3, report, 20)
  task(['Bücher einpacken', 'Pack the books'], 3, flat, 90)
  block(['Zahnarzt', 'Dentist'], 1, 8 * 60, 45, { space: 'private' })
  block(['Abstimmung Quartalsbericht', 'Report review'], 2, 10 * 60, 60, { space: 'work' })

  // The inbox: things without a day yet.
  task(['Newsletter-Idee notieren', 'Note the newsletter idea'], null, null, null)
  task(['Angebot für Umzugswagen vergleichen', 'Compare van rental offers'], null, flat, 30)
  task(['Analytics einrichten', 'Set up analytics'], null, web, 45)
  task(['Geschenk für Papa', 'Present for Dad'], null, null, null, { space: 'private' })

  /* Two collections to show what they are for: recipes with a link, and a reading list. */
  const collections: Collection[] = []
  const items: Item[] = []
  const collection = (key: string, name: Text, color: number, space: Space | null, fields: Array<[id: string, name: Text, type: FieldType]>) => {
    collections.push({ id: `demo-c-${key}`, name: tx(name), color: PROJECT_COLORS[color], space, fields: fields.map(([id, n, type]) => ({ id: `demo-f-${id}`, name: tx(n), type })), view: 'table', sortIndex: collections.length + 1, createdAt: created + collections.length })
    return `demo-c-${key}`
  }
  const item = (collectionId: string, title: Text, values: Record<string, FieldValue | Text>, extra: { note?: Text; link?: string } = {}) => {
    const stored = Object.fromEntries(Object.entries(values).map(([k, v]) => [`demo-f-${k}`, Array.isArray(v) ? tx(v) : v]))
    items.push({ id: `demo-i-${items.length}`, collectionId, title: tx(title), note: extra.note ? tx(extra.note) : '', link: extra.link ?? '', values: stored, sortIndex: items.length + 1, createdAt: created + items.length })
  }
  const recipes = collection('recipes', ['Rezepte', 'Recipes'], 0, 'private', [
    ['kind', ['Art', 'Kind'], 'select'],
    ['time', ['Dauer (Min.)', 'Time (min)'], 'number'],
    ['cooked', ['Gekocht', 'Cooked'], 'checkbox'],
    ['rating', ['Bewertung', 'Rating'], 'rating'],
  ])
  item(recipes, ['One-Pot-Pasta mit Tomaten', 'One-pot pasta with tomatoes'], { kind: ['Vegetarisch', 'Vegetarian'], time: 30, cooked: true, rating: 4 }, { note: ['Mit etwas mehr Knoblauch noch besser.', 'Even better with a little more garlic.'] })
  item(recipes, ['Linsen-Dal mit Spinat', 'Lentil dal with spinach'], { kind: ['Vegan', 'Vegan'], time: 45, cooked: true, rating: 5 })
  item(recipes, ['Kürbis-Lasagne', 'Pumpkin lasagne'], { kind: ['Vegetarisch', 'Vegetarian'], time: 90 }, { link: 'https://example.com/kuerbis-lasagne' })
  item(recipes, ['Dinkel-Körner-Brot', 'Spelt seed bread'], { kind: ['Backen', 'Baking'] })
  const books = collection('books', ['Bücher', 'Books'], 5, null, [
    ['status', ['Status', 'Status'], 'select'],
    ['author', ['Autor', 'Author'], 'text'],
    ['genre', ['Genre', 'Genre'], 'select'],
    ['brating', ['Bewertung', 'Rating'], 'rating'],
  ])
  item(books, ['Atomic Habits', 'Atomic Habits'], { status: ['Lese ich', 'Reading'], author: 'James Clear', genre: ['Sachbuch', 'Non-fiction'] })
  item(books, ['Das Café am Rande der Welt', 'The Why Café'], { status: ['Gelesen', 'Read'], author: 'John Strelecky', genre: ['Ratgeber', 'Self-help'], brating: 4 })
  item(books, ['Deep Work', 'Deep Work'], { status: ['Als Nächstes', 'Up next'], author: 'Cal Newport', genre: ['Sachbuch', 'Non-fiction'] })

  return { projects, tasks, timeEntries, blocks, collections, items }
}
