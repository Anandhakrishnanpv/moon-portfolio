import { describe, expect, it } from 'vitest'
import { P_CYCLE, P_HOLD, WanderingP } from './wanderingP'
import { P_FIGURE } from './constellations'

const home = P_FIGURE.points.map(([el, daz]) => [el, P_FIGURE.azimuthFromEarth + daz] as [number, number])
const out: [number, number] = [0, 0]
const dist = (a: [number, number], b: [number, number]) => Math.hypot(a[0] - b[0], a[1] - b[1])

describe('the wandering P', () => {
  it('holds the figure for the first 10 s of every cycle', () => {
    const w = new WanderingP(home, 42)
    for (const c of [0, 1, 5])
      for (const t of [0, 3, P_HOLD - 0.01])
        home.forEach((h, i) => expect(dist(w.at(i, c * P_CYCLE + t, out), h)).toBeLessThan(1e-9))
  })

  it('is apart mid-cycle, and home again by its end', () => {
    const w = new WanderingP(home, 7)
    const mid = home.reduce((s, h, i) => s + dist([...w.at(i, 70, out)] as [number, number], h), 0) / home.length
    expect(mid).toBeGreaterThan(10)
    home.forEach((h, i) => expect(dist(w.at(i, P_CYCLE - 0.5, out), h)).toBeLessThan(1e-9))
  })

  it('leaves one by one', () => {
    const w = new WanderingP(home, 3)
    const away = (t: number) => home.filter((h, i) => dist(w.at(i, t, out), h) > 1e-6).length
    expect(away(P_HOLD + 1)).toBe(1)
    expect(away(P_HOLD + 30)).toBe(home.length)
  })

  it('moves smoothly: no jumps between close times, whatever the step', () => {
    const w = new WanderingP(home, 11)
    for (let i = 0; i < home.length; i++) {
      let prev: [number, number] = [...w.at(i, 0, out)] as [number, number]
      let prevStep = 0
      for (let t = 0.05; t < 2 * P_CYCLE; t += 0.05) {
        const p: [number, number] = [...w.at(i, t, out)] as [number, number]
        const step = dist(p, prev)
        expect(step).toBeLessThan(0.25) // (≤ 5°/s)
        expect(Math.abs(step - prevStep)).toBeLessThan(0.02) // (no sudden change of speed)
        prev = p
        prevStep = step
      }
    }
  })

  it('takes new paths every cycle', () => {
    const w = new WanderingP(home, 5)
    const a = [...w.at(4, 60, out)]
    const b = [...w.at(4, P_CYCLE + 60, out)]
    expect(dist(a as [number, number], b as [number, number])).toBeGreaterThan(1)
  })
})
