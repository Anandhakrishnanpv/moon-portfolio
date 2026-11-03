import { describe, expect, it } from 'vitest'
import { REVEAL_DURATION, revealAt } from '../src/experience/reveal/reveal'

describe('the opening reveal', () => {
  const at = (t: number) => revealAt(t)
  it('starts with nothing built and ends with everything', () => {
    const a = at(0),
      z = at(REVEAL_DURATION)
    expect(a.R).toBeLessThanOrEqual(8) // (only a small disc under the rover)
    expect(a.roverH).toBeLessThan(0)
    expect(a.sky).toBe(0)
    expect(z.done).toBe(true)
    expect(z.R).toBeGreaterThanOrEqual(999) // the whole moon (its far side is ~950 m off)
    expect(z.roverH).toBeGreaterThan(2.1) // taller than the rover
    expect(z.sky).toBe(1)
    expect(z.shadow).toBe(1)
    expect(z.tint).toBe(0)
  })
  it('builds in order: the rover, then the ground out to the horizon, then the sky and the shadows', () => {
    let prevR = -1,
      prevH = -1
    for (let t = 0; t <= REVEAL_DURATION; t += 0.05) {
      const s = at(t)
      expect(s.R).toBeGreaterThanOrEqual(prevR - 1e-9) // never un-builds
      expect(s.roverH).toBeGreaterThanOrEqual(prevH - 1e-9)
      prevR = s.R
      prevH = s.roverH
    }
    const ts = [...Array(200).keys()].map((i) => i * 0.05)
    const roverDone = ts.find((t) => at(t).roverH >= 2.1)!
    const groundFar = ts.find((t) => at(t).R >= 500)!
    const skyUp = ts.find((t) => at(t).sky > 0.5)!
    expect(roverDone).toBeLessThan(groundFar)
    expect(groundFar).toBeLessThan(skyUp)
  })
})
