import { describe, expect, it } from 'vitest'
import * as THREE from 'three'
import { CRACK, VILLAGES, VILLAGE_R } from '../src/content/villages'
import { chartPoint } from '../src/experience/world/planet'
import { STATION_POS } from '../src/experience/stations/stationPlace'
import { initLayout, KEEP } from '../src/systems/workers/layout'
import { createMinis, minis, minisSummary, stepMinis, villages, type CrowdWorld } from '../src/systems/crowd/minis'
import { ritualHooks } from '../src/systems/crowd/ritual'
import { DAY, T_EPOCH } from '../src/experience/world/sunClock'
import { createRacers, raceOrder, racers, route, standings, stepRacers } from '../src/systems/crowd/racers'

describe('the mini workers', () => {
  it('have their villages and the Crack on open ground, clear of everything', () => {
    initLayout(() => [8, -6])
    const pts = [...VILLAGES.map((v) => chartPoint(v.x, v.z)), chartPoint(CRACK.x, CRACK.z)]
    for (const p of pts) {
      for (const k of KEEP) expect(p.distanceTo(k.p) - k.r).toBeGreaterThan(VILLAGE_R)
      for (const s of STATION_POS) expect(p.distanceTo(s)).toBeGreaterThan(100)
    }
    for (let a = 0; a < pts.length; a++) for (let b = a + 1; b < pts.length; b++) expect(pts[a].distanceTo(pts[b])).toBeGreaterThan(200)
  })

  it('live their day in their villages, playing and working, out of the way of the player and each other', () => {
    createMinis()
    expect(minis.length).toBe(200)
    expect(minis.filter((m) => m.role === 'child').length).toBeGreaterThanOrEqual(50)
    const player = villages[0].centre.clone().add(new THREE.Vector3(6, 0, 3))
    const w: CrowdWorld = { cam: villages[0].centre.clone(), player, playerSpeed: 0, clock: T_EPOCH, night: 0 }
    const seen = new Set<string>()
    let minPlayer = Infinity,
      minKeep = Infinity,
      games = 0
    for (let f = 0; f < 60 * 120; f++) {
      w.clock = T_EPOCH + f / 60
      stepMinis(1 / 60, w, ritualHooks)
      if (f % 30 === 0) {
        for (const m of minis) {
          seen.add(m.act)
          if (m.act === 'game') games++
          minPlayer = Math.min(minPlayer, m.pos.distanceTo(player))
          for (const k of KEEP) if (Math.abs(k.p.x - m.pos.x) < k.r + 2 && Math.abs(k.p.z - m.pos.z) < k.r + 2) minKeep = Math.min(minKeep, m.pos.distanceTo(k.p) - k.r)
        }
      }
    }
    console.log('acts seen', [...seen].join(' '), '; now', JSON.stringify(minisSummary()), '; min to player', minPlayer.toFixed(2))
    for (const a of ['wander', 'inspect', 'game', 'gossip']) expect(seen.has(a)).toBe(true)
    expect(games).toBeGreaterThan(0)
    expect(minPlayer).toBeGreaterThan(1.8)
    expect(minKeep).toBeGreaterThan(-0.3)
    // and they stay at home (or on a carrier's errand)
    for (const m of minis) if (m.act !== 'carry') expect(m.pos.distanceTo(villages[m.home].centre)).toBeLessThan(VILLAGE_R + 20)
  }, 60000)

  it('go home to sleep at dusk', () => {
    const w: CrowdWorld = { cam: villages[0].centre.clone(), player: null, playerSpeed: 0, clock: DAY - 10, night: 0.5 }
    for (let f = 0; f < 60 * 40; f++) stepMinis(1 / 60, w, ritualHooks)
    expect(minis.every((m) => m.act === 'sleep')).toBe(true)
  }, 60000)

  it('have five racers circling the moon on a line clear of everything, swapping places', () => {
    createRacers()
    expect(racers.length).toBe(5)
    expect(route.clear).toBeGreaterThan(25)
    const leaders = new Set<number>()
    for (let f = 0; f < 60 * 400; f++) {
      stepRacers(1 / 60, null, f / 60)
      if (f % 60 === 0) leaders.add(raceOrder()[0])
    }
    console.log('racers', JSON.stringify(standings.map((s) => [s.name, s.laps, s.wins, Math.round(s.s)])), 'leaders', [...leaders].join(','))
    for (const s of standings) expect(s.laps).toBeGreaterThanOrEqual(2)
    expect(leaders.size).toBeGreaterThanOrEqual(2)
    for (const m of racers) for (const k of KEEP) expect(m.pos.distanceTo(k.p)).toBeGreaterThan(k.r)
  }, 60000)
})
