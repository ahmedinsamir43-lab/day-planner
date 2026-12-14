import { describe, expect, it } from 'vitest'
import { suggestFromText } from './capture'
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
