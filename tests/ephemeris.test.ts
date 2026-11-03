import { describe, expect, it } from 'vitest'
import { dot, heliocentric, julianDate, localFrame, moonFrame, moonGeocentric, skyAt, type Vec3 } from '../src/experience/sky/ephemeris'

const jd = (iso: string) => julianDate(Date.parse(iso))
const unit = (v: Vec3): Vec3 => {
  const l = Math.hypot(...v)
  return [v[0] / l, v[1] / l, v[2] / l]
}
const angle = (a: Vec3, b: Vec3) => (Math.acos(Math.max(-1, Math.min(1, dot(unit(a), unit(b))))) * 180) / Math.PI
const earthAt = (t: number): Vec3 => {
  const emb = heliocentric('emb', t),
    m = moonGeocentric(t)
  return [emb[0] - m[0] / 149597870.7 / 82.30056, emb[1] - m[1] / 149597870.7 / 82.30056, emb[2] - m[2] / 149597870.7 / 82.30056]
}
/** Elongation (°) of a planet from the Sun, seen from Earth. */
const elongation = (planet: Parameters<typeof heliocentric>[0], t: number) => {
  const e = earthAt(t),
    p = heliocentric(planet, t)
  return angle([-e[0], -e[1], -e[2]], [p[0] - e[0], p[1] - e[1], p[2] - e[2]])
}

describe('ephemeris against known 2026 events', () => {
  it('Earth is at perihelion (0.983 AU) in early January', () => {
    expect(Math.hypot(...earthAt(jd('2026-01-03T00:00Z')))).toBeCloseTo(0.9833, 3)
  })
  it('full Moon 2026-01-03 10:03 UT and new Moon 2026-01-18 19:52 UT', () => {
    const elong = (iso: string) => {
      const t = jd(iso),
        e = earthAt(t)
      return angle([-e[0], -e[1], -e[2]], moonGeocentric(t))
    }
    expect(elong('2026-01-03T10:03Z')).toBeGreaterThan(175)
    expect(elong('2026-01-18T19:52Z')).toBeLessThan(5)
  })
  it('Venus at superior conjunction (2026-01-06), Mars at conjunction (2026-01-09)', () => {
    expect(elongation('venus', jd('2026-01-06T00:00Z'))).toBeLessThan(2)
    expect(elongation('mars', jd('2026-01-09T00:00Z'))).toBeLessThan(2)
  })
  it('Jupiter at opposition (2026-01-10) and Saturn at opposition (2026-10-04)', () => {
    expect(elongation('jupiter', jd('2026-01-10T00:00Z'))).toBeGreaterThan(178)
    expect(elongation('saturn', jd('2026-10-04T00:00Z'))).toBeGreaterThan(177)
  })
  it('keeps the Moon’s near side toward Earth: the sub-Earth point stays within the libration range', () => {
    let maxLon = 0,
      maxLat = 0
    for (let k = 0; k < 120; k++) {
      const t = jd('2026-01-01T00:00Z') + k * 3.1
      const R = moonFrame(t),
        m = moonGeocentric(t)
      const toEarth: Vec3 = unit([-m[0], -m[1], -m[2]])
      const b: Vec3 = [
        R[0] * toEarth[0] + R[1] * toEarth[1] + R[2] * toEarth[2],
        R[3] * toEarth[0] + R[4] * toEarth[1] + R[5] * toEarth[2],
        R[6] * toEarth[0] + R[7] * toEarth[1] + R[8] * toEarth[2],
      ]
      maxLon = Math.max(maxLon, Math.abs((Math.atan2(b[1], b[0]) * 180) / Math.PI))
      maxLat = Math.max(maxLat, Math.abs((Math.asin(b[2]) * 180) / Math.PI))
    }
    // Optical libration reaches about ±7.9° in longitude and ±6.9° in latitude.
    expect(maxLon).toBeGreaterThan(5)
    expect(maxLon).toBeLessThan(9)
    expect(maxLat).toBeGreaterThan(5)
    expect(maxLat).toBeLessThan(8)
  })
  it('puts Earth where the site’s position on the near side says it should be', () => {
    // From 42.9° S, 42.0° E, Earth is ~57° from the zenith (±libration).
    const s = skyAt({ lat: -42.9, lon: 42.0 }, jd('2026-11-02T00:00Z'))
    const alt = (Math.asin(s.earth[1]) * 180) / Math.PI
    expect(alt).toBeGreaterThan(33 - 9)
    expect(alt).toBeLessThan(33 + 9)
    void localFrame
  })
})
