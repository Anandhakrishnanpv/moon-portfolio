import { describe, expect, it } from 'vitest'
import { CYCLE, DAY, hourAt, KEY_DIRS, placeSun, sunAtHour, sunUniforms, SUN_NOW, T_EPOCH } from '../src/experience/world/sunClock'
import { SUN_DIR } from '../src/experience/world/constants'

const deg = (r: number) => (r * 180) / Math.PI
const el = (v: { y: number }) => deg(Math.asin(v.y))
const az = (v: { x: number; z: number }) => (deg(Math.atan2(v.x, -v.z)) + 360) % 360

describe('the sun clock', () => {
  it("starts a visit at the sky's designed morning (the epoch's Sun)", () => {
    const s = sunAtHour(hourAt(T_EPOCH))
    expect(s.angleTo(SUN_DIR.clone().normalize())).toBeLessThan(1e-6)
    expect(T_EPOCH).toBeGreaterThan(0)
    expect(T_EPOCH).toBeLessThan(DAY / 4)
  })
  it('rises in the east, culminates in the north ~47° up, sets in the west, and is down all night', () => {
    placeSun(2)
    expect(el(SUN_NOW)).toBeLessThan(3)
    expect(Math.abs(az(SUN_NOW) - 90)).toBeLessThan(5)
    placeSun(DAY / 2)
    expect(el(SUN_NOW)).toBeGreaterThan(45)
    expect(el(SUN_NOW)).toBeLessThan(52)
    expect(Math.min(az(SUN_NOW), 360 - az(SUN_NOW))).toBeLessThan(1)
    placeSun(DAY - 2)
    expect(Math.abs(az(SUN_NOW) - 270)).toBeLessThan(5)
    for (let t = DAY + 20; t < CYCLE - 20; t += 20) expect(placeSun(t)).toBeLessThan(0)
    for (let t = 20; t < DAY - 20; t += 20) expect(placeSun(t)).toBeGreaterThan(0)
  })
  it('gives the ground its place among the baked key hours', () => {
    placeSun(0)
    expect(sunUniforms.uSunKey.value).toBeCloseTo(0, 1)
    placeSun(DAY / 2)
    expect(sunUniforms.uSunKey.value).toBeCloseTo(3, 3)
    placeSun(DAY)
    expect(sunUniforms.uSunKey.value).toBeCloseTo(6, 1)
    placeSun(DAY + (CYCLE - DAY) / 2)
    expect(sunUniforms.uSunKey.value).toBeGreaterThanOrEqual(0)
    expect(sunUniforms.uSunKey.value).toBeLessThanOrEqual(6)
    expect(KEY_DIRS).toHaveLength(7)
  })
})
