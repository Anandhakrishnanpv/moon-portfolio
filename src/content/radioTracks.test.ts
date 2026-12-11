import { describe, expect, it } from 'vitest'
import { moodAt, TRACKS } from './radioTracks'

describe('Moon FM songs', () => {
  it('each song has sections in order, starting at 0 and ending before the song does', () => {
    for (const t of TRACKS) {
      expect(t.sections[0].from).toBe(0)
      for (let i = 1; i < t.sections.length; i++) expect(t.sections[i].from).toBeGreaterThan(t.sections[i - 1].from)
      expect(t.sections[t.sections.length - 1].from).toBeLessThan(t.duration)
    }
  })
  it('finds the mood at a time', () => {
    const cw = TRACKS[0]
    expect(moodAt(cw, 5)).toBe('dawn')
    expect(moodAt(cw, 60)).toBe('drive')
    expect(moodAt(cw, 190)).toBe('hush')
    expect(moodAt(cw, 240)).toBe('dusk')
    expect(moodAt(TRACKS[1], 50)).toBe('cruise')
  })
})
