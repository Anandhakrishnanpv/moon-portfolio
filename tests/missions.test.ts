import { describe, expect, it } from 'vitest'
import * as THREE from 'three'
import { SIDE_MISSIONS, type Pt } from '../src/content/missions'
import { LORE } from '../src/content/lore'
import { initLayout, KEEP } from '../src/systems/workers/layout'
import { createMinis, stepMinis } from '../src/systems/crowd/minis'
import { createRacers } from '../src/systems/crowd/racers'
import { placeOf, sideTarget, stepSide, useSide, type SideWorld } from '../src/systems/missions/side'

describe('the side missions (content/missions.ts, systems/missions/side.ts)', () => {
  it('are thirty, each with steps, and their lore pages exist', () => {
    expect(SIDE_MISSIONS.length).toBe(30)
    expect(new Set(SIDE_MISSIONS.map((m) => m.n)).size).toBe(30)
    for (const m of SIDE_MISSIONS) {
      expect(m.steps.length).toBeGreaterThan(0)
      if (m.lore) expect(LORE.some((l) => l.id === m.lore)).toBe(true)
    }
    for (const l of LORE) expect(l.source.length).toBeGreaterThan(3)
  })

  it('send you only to open ground (clear of stations and sites)', () => {
    initLayout(() => [8, -6])
    const pts: Pt[] = []
    for (const m of SIDE_MISSIONS)
      for (const s of m.steps) {
        if ('p' in s) pts.push(s.p)
        if ('ps' in s) pts.push(...s.ps)
        if ('to' in s) pts.push(s.to)
      }
    const p = new THREE.Vector3()
    for (const q of pts) {
      if ('cave' in q || !q.v) continue // (cave places; and the lander, which is the point)
      placeOf(q, p)
      for (const k of KEEP) expect(p.distanceTo(k.p) - k.r, JSON.stringify(q)).toBeGreaterThan(4)
    }
  })

  it('can each be played through on the surface (driving to every place in turn)', () => {
    createMinis()
    createRacers()
    const w: SideWorld = { pos: new THREE.Vector3(), speed: 0, night: false, chamber: null }
    const target = new THREE.Vector3()
    for (const m of SIDE_MISSIONS) {
      if (m.steps.some((s) => ('p' in s && 'cave' in s.p) || ('to' in s && 'cave' in s.to))) continue // (the caves: played in QA)
      useSide.getState().start(m.n)
      for (let f = 0; f < 20000 && useSide.getState().active === m.n; f++) {
        const s = useSide.getState()
        const st = m.steps[s.step]
        if (st.k === 'hour') w.night = st.when === 'night'
        // drive straight to wherever the guide points (and stand still there)
        if (sideTarget(target)) w.pos.copy(target)
        w.speed = 0
        stepSide(1 / 10, w)
        stepMinis(1 / 10, { cam: w.pos, player: w.pos, playerSpeed: 0, clock: 100, night: 0 })
      }
      expect(useSide.getState().active, m.title).toBe(null)
      expect(useSide.getState().done).toContain(m.n)
    }
  }, 120000)
})
