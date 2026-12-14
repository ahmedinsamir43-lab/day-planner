import { describe, expect, it } from 'vitest'
import { entriesFromText, suggestFromText } from './capture'
import { entriesFromIcs } from './ics'
import { eventsToIncoming, fetchEvents } from './google'

const MON = '2026-12-14'

describe('task suggestion from screenshot text', () => {
  it('takes the first line that reads like words as the title', () => {
    expect(suggestFromText('14:32\n\n  Angebot an Frau Keller schicken  \nBitte bis Freitag', MON).title).toBe('Angebot an Frau Keller schicken')
    expect(suggestFromText('', MON)).toEqual({ title: '', date: null, startMin: null })
  })

  it('finds days', () => {
    expect(suggestFromText('Abgabe am 18.12.', MON).date).toBe('2026-12-18')
    expect(suggestFromText('Termin 03.01.', MON).date).toBe('2027-01-03')
    expect(suggestFromText('Termin 3.2.2027', MON).date).toBe('2027-02-03')
    expect(suggestFromText('due 2026-12-20', MON).date).toBe('2026-12-20')
    expect(suggestFromText('Können wir morgen telefonieren?', MON).date).toBe('2026-12-15')
    expect(suggestFromText('Guten Morgen, kurze Frage', MON).date).toBeNull()
    expect(suggestFromText('bis Freitag bitte', MON).date).toBe('2026-12-18')
    expect(suggestFromText('see you Monday', MON).date).toBe('2026-12-21')
    expect(suggestFromText('heute noch', MON).date).toBe(MON)
  })

  it('finds times of day', () => {
    expect(suggestFromText('Call um 14:30', MON).startMin).toBe(870)
    expect(suggestFromText('Treffen 9 Uhr', MON).startMin).toBe(540)
    expect(suggestFromText('um 15.30 Uhr', MON).startMin).toBe(930)
    expect(suggestFromText('meeting at 3pm', MON).startMin).toBe(900)
    expect(suggestFromText('Version 2.10 ist da', MON).startMin).toBeNull()
    expect(suggestFromText('am 18.12. um 10:00', MON)).toMatchObject({ date: '2026-12-18', startMin: 600 })
  })
})

describe('several entries from calendar text', () => {
  it('reads an agenda: a title with its time span beside, above or below', () => {
    const text = ['Montag, 14. Dezember 2026', '09:00 – 09:30 Standup', 'Kundentermin Keller', '10:00 - 11:30', '13:00–14:00', 'Mittagessen mit Jana', '15.30 - 16.15 Uhr Review'].join('\n')
    expect(entriesFromText(text, MON)).toEqual([
      { title: 'Standup', date: MON, startMin: 540, endMin: 570 },
      { title: 'Kundentermin Keller', date: MON, startMin: 600, endMin: 690 },
      { title: 'Mittagessen mit Jana', date: MON, startMin: 780, endMin: 840 },
      { title: 'Review', date: MON, startMin: 930, endMin: 975 },
    ])
  })

  it('follows day headers and understands am/pm', () => {
    const text = ['Tuesday, December 15', '9:00 AM - 10:00 AM  Planning', '2 – 3:30pm Design review', 'Wed, Dec 16', '11:30 - 1:00 Lunch'].join('\n')
    expect(entriesFromText(text, MON)).toEqual([
      { title: 'Planning', date: '2026-12-15', startMin: 540, endMin: 600 },
      { title: 'Design review', date: '2026-12-15', startMin: 840, endMin: 930 },
      { title: 'Lunch', date: '2026-12-16', startMin: 690, endMin: 780 },
    ])
  })

  it('does not take numbers and dates for time spans', () => {
    expect(entriesFromText('Tisch für 3-4 Personen reservieren', MON)).toEqual([{ title: 'Tisch für 3-4 Personen reservieren', date: null, startMin: null, endMin: null }])
    expect(entriesFromText('14.12. 10:00-11:00 Jour fixe', MON)).toEqual([{ title: 'Jour fixe', date: MON, startMin: 600, endMin: 660 }])
    expect(entriesFromText('3 Mails beantworten', MON)[0].date).toBeNull()
  })

  it('takes lines that start with a time as appointments without an end', () => {
    expect(entriesFromText('09:00 Standup\n11:15 Zahnarzt\n', MON)).toEqual([
      { title: 'Standup', date: null, startMin: 540, endMin: null },
      { title: 'Zahnarzt', date: null, startMin: 675, endMin: null },
    ])
  })

  it('falls back to one task for plain text, and to nothing for none', () => {
    expect(entriesFromText('Angebot an Frau Keller schicken\nbis Freitag', MON)).toEqual([{ title: 'Angebot an Frau Keller schicken', date: '2026-12-18', startMin: null, endMin: null }])
    expect(entriesFromText('  \n', MON)).toEqual([])
  })
})

describe('calendar files', () => {
  const ics = (...events: string[][]) => ['BEGIN:VCALENDAR', 'VERSION:2.0', ...events.flatMap((e) => ['BEGIN:VEVENT', ...e, 'END:VEVENT']), 'END:VCALENDAR'].join('\r\n')

  it('reads timed events, unfolds long lines and skips all-day and cancelled ones', () => {
    const text = ics(
      ['DTSTART;TZID=W. Europe Standard Time:20261215T140000', 'DTEND;TZID=W. Europe Standard Time:20261215T150000', 'SUMMARY:Budget\\, Runde 2 mit sehr lan', ' gem Titel', 'BEGIN:VALARM', 'TRIGGER:-PT15M', 'DESCRIPTION:Reminder', 'END:VALARM'],
      ['DTSTART;VALUE=DATE:20261216', 'DTEND;VALUE=DATE:20261217', 'SUMMARY:Urlaub'],
      ['DTSTART:20261214T090000', 'DTEND:20261214T091500', 'SUMMARY:Standup'],
      ['DTSTART:20261214T100000', 'DTEND:20261214T110000', 'SUMMARY:Abgesagt', 'STATUS:CANCELLED'],
    )
    expect(entriesFromIcs(text, MON)).toEqual([
      { title: 'Standup', date: MON, startMin: 540, endMin: 555 },
      { title: 'Budget, Runde 2 mit sehr langem Titel', date: '2026-12-15', startMin: 840, endMin: 900 },
    ])
  })

  it('turns UTC into local time', () => {
    const [e] = entriesFromIcs(ics(['DTSTART:20261214T120000Z', 'DTEND:20261214T123000Z', 'SUMMARY:Call']), MON)
    const local = new Date(Date.UTC(2026, 11, 14, 12, 0))
    expect(e.startMin).toBe(local.getHours() * 60 + local.getMinutes())
    expect((e.endMin as number) - (e.startMin as number)).toBe(30)
  })

  it('spreads weekly and daily repeats over the coming weeks', () => {
    const weekly = entriesFromIcs(ics(['DTSTART:20261201T090000', 'DTEND:20261201T093000', 'SUMMARY:Jour fixe', 'RRULE:FREQ=WEEKLY;BYDAY=TU,TH;UNTIL=20261224T000000Z', 'EXDATE:20261217T090000']), MON)
    expect(weekly.map((e) => e.date)).toEqual(['2026-12-01', '2026-12-15', '2026-12-22', '2026-12-24'])
    const everyOther = entriesFromIcs(ics(['DTSTART:20261207T080000', 'DTEND:20261207T083000', 'SUMMARY:Sport', 'RRULE:FREQ=WEEKLY;INTERVAL=2;COUNT=4']), MON)
    expect(everyOther.map((e) => e.date)).toEqual(['2026-12-07', '2026-12-21', '2027-01-04', '2027-01-18'])
    const daily = entriesFromIcs(ics(['DTSTART:20261213T070000', 'DTEND:20261213T071500', 'SUMMARY:Lesen', 'RRULE:FREQ=DAILY;COUNT=4']), MON)
    expect(daily.map((e) => e.date)).toEqual(['2026-12-13', '2026-12-14', '2026-12-15', '2026-12-16'])
  })
})

describe('Google events', () => {
  it('keeps timed events and drops all-day and cancelled ones', () => {
    const incoming = eventsToIncoming(
      [
        { id: '1', summary: ' Standup ', start: { dateTime: '2026-12-14T09:00:00+01:00' }, end: { dateTime: '2026-12-14T09:15:00+01:00' } },
        { id: '2', summary: 'Urlaub', start: { date: '2026-12-14' }, end: { date: '2026-12-15' } },
        { id: '3', status: 'cancelled', start: { dateTime: '2026-12-14T10:00:00+01:00' }, end: { dateTime: '2026-12-14T11:00:00+01:00' } },
        { id: '4', start: { dateTime: '2026-12-14T12:00:00+01:00' }, end: { dateTime: '2026-12-14T13:00:00+01:00' } },
      ],
      'Ohne Titel',
    )
    expect(incoming).toEqual([
      { externalId: '1', title: 'Standup', start: Date.parse('2026-12-14T08:00:00Z'), end: Date.parse('2026-12-14T08:15:00Z') },
      { externalId: '4', title: 'Ohne Titel', start: Date.parse('2026-12-14T11:00:00Z'), end: Date.parse('2026-12-14T12:00:00Z') },
    ])
  })

  it('reads all pages and sends the token', async () => {
    const calls: Array<{ url: URL; auth: string }> = []
    const fake = (async (url: URL, init: { headers: { Authorization: string } }) => {
      calls.push({ url, auth: init.headers.Authorization })
      const page = url.searchParams.get('pageToken')
      return { ok: true, json: async () => (page ? { items: [{ id: 'b' }] } : { items: [{ id: 'a' }], nextPageToken: 'p2' }) }
    }) as unknown as typeof fetch
    const events = await fetchEvents('tok', 0, 1000, fake)
    expect(events.map((e) => e.id)).toEqual(['a', 'b'])
    expect(calls).toHaveLength(2)
    expect(calls[0].auth).toBe('Bearer tok')
    expect(calls[0].url.searchParams.get('singleEvents')).toBe('true')
  })

  it('reports a refused request', async () => {
    const fake = (async () => ({ ok: false, status: 401 })) as unknown as typeof fetch
    await expect(fetchEvents('tok', 0, 1, fake)).rejects.toThrow('google 401')
  })
})
