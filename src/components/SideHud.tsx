import { useEffect, useRef } from 'react'
import * as THREE from 'three'
import { SIDE_MISSIONS } from '../content/missions'
import { LORE } from '../content/lore'
import { sideTarget, stepSide, useSide, type SideWorld } from '../systems/missions/side'
import { useMissions } from '../systems/missions/missions'
import { targetOverride, type Target } from '../systems/route/target'
import { controls } from '../systems/input/controls'
import { view } from '../systems/interaction/view'
import { minis } from '../systems/crowd/minis'
import { dayNight } from '../experience/world/daynight'
import { lift } from '../experience/cave/lift'
import { useCave } from '../stores/cave'
import { useReveal } from '../stores/reveal'
import { useMap } from '../systems/map/pauseMap'
import { flag } from '../stores/profileFlags'
import '../styles/side.css'

/**
 * The mini workers' side missions on screen (content/missions.ts, run by systems/missions/side.ts), and the
 * storytellers' tales (content/lore.ts).
 *
 *  - Stopped in a village whose giver has a mission for you: a card — who, the title, a line — and E takes it.
 *  - While one is on: one line at the top — its title, the step, a count or the seconds left — and the guide
 *    (route/target.ts) leads to where the step is. It ends with the banner; the pause map keeps the journal.
 *  - Stopped by a storyteller who's telling (within 12 m, ~10 s): you hear a tale — a page for the journal, its
 *    claim in a banner (what's true is in the journal: components/Journal.tsx).
 *
 * It steps the missions too (a frame loop of its own: none of it needs the 3D scene).
 */
const STORY_R = 12
const STORY_S = 10

export function SideHud() {
  const stage = useReveal((s) => s.stage)
  const offer = useSide((s) => s.offer)
  const active = useSide((s) => s.active)
  const step = useSide((s) => s.step)
  const got = useSide((s) => s.got)
  const lineRef = useRef<HTMLSpanElement>(null)

  useEffect(() => {
    if (flag('nominis')) return
    let raf = 0
    let last = performance.now()
    const prev = new THREE.Vector3()
    let have = false
    let speed = 0
    let story = 0
    const w: SideWorld = { pos: new THREE.Vector3(), speed: 0, night: false, chamber: null }
    const tgt: Target = { key: -5000, pos: new THREE.Vector3(), title: '', station: -1, kind: 'waypoint' }
    const loop = () => {
      raf = requestAnimationFrame(loop)
      const now = performance.now()
      const dt = Math.min(0.1, (now - last) / 1000)
      last = now
      if (!view.ready || dt <= 0) return
      if (have) speed = THREE.MathUtils.lerp(speed, prev.distanceTo(view.pos) / dt, Math.min(1, dt * 5))
      prev.copy(view.pos)
      have = true
      w.pos.copy(view.pos)
      w.speed = speed
      w.night = dayNight.k > 0.5
      // below: which chamber (the caves' layout is in once the lift has gone down)
      w.chamber = null
      if (useCave.getState().phase !== 'surface' && lift.lay) {
        const U = lift.lay.U0
        const c = lift.lay.chamberAt(view.pos.x - U[0], view.pos.y - U[1], view.pos.z - U[2])
        w.chamber = c ? c.kind : null
      }
      stepSide(dt, w)
      // the running line: the step's words, and the clock for a timed one
      const s = useSide.getState()
      if (s.active != null && lineRef.current) {
        const words = sideTarget(tgt.pos) ?? ''
        const m = SIDE_MISSIONS.find((x) => x.n === s.active)!
        const st = m.steps[s.step]
        const tail = st.k === 'timed' || st.k === 'route' ? ` · ${Math.ceil(s.left)} s` : st.k === 'stay' || st.k === 'still' ? ` · ${Math.floor(s.held)} / ${st.s} s` : ''
        const text = words.slice(m.title.length + 2) + tail
        if (lineRef.current.textContent !== text) lineRef.current.textContent = text
      }
      // the storytellers: stopped near one who's telling, long enough, and you've heard a tale
      if (useCave.getState().phase === 'surface' && speed < 1) {
        let near = false
        for (const m of minis) if (m.act === 'tell' && m.pos.distanceTo(view.pos) < STORY_R) near = true
        story = near ? story + dt : 0
        if (story > STORY_S) {
          story = -1e9 // (one tale a stop)
          const known = useSide.getState().lore
          const page = LORE.find((p) => !known.includes(p.id))
          if (page) {
            useSide.getState().learn(page.id)
            useMissions.getState().push({ kind: 'start', number: 'A storyteller’s tale · in the journal', title: page.title, sub: page.claim, side: 'tale' })
          }
        }
      } else if (speed > 2) story = 0
    }
    // the guide leads to the step's place while a mission is on (a time trial's gates come first)
    loop()
    const before = targetOverride.get
    targetOverride.get = () => {
      const o = before?.()
      if (o) return o
      const s = useSide.getState()
      if (s.active == null) return null
      const words = sideTarget(tgt.pos)
      if (!words) return null
      tgt.key = -5000 - s.active * 40 - s.step * 8 - Math.min(7, s.got)
      tgt.title = SIDE_MISSIONS.find((x) => x.n === s.active)!.title
      return tgt
    }
    const off = controls.onPress((a) => {
      if (a !== 'interact' || useMap.getState().open) return
      const s = useSide.getState()
      if (s.active == null && s.offer != null) s.start(s.offer)
    })
    return () => {
      cancelAnimationFrame(raf)
      targetOverride.get = before
      off()
    }
  }, [])

  if (stage !== 'done' || flag('nominis')) return null
  const o = offer != null && active == null ? SIDE_MISSIONS.find((x) => x.n === offer) : null
  const a = active != null ? SIDE_MISSIONS.find((x) => x.n === active) : null
  return (
    <>
      {o && (
        <div className="side-card" role="status">
          <p className="side-card__kind">
            {o.giver} · side mission {String(o.n).padStart(2, '0')}
          </p>
          <p className="side-card__name">{o.title}</p>
          <p className="side-card__blurb">{o.blurb}</p>
          <p className="side-card__how">
            <kbd>E</kbd> Take it
          </p>
        </div>
      )}
      {a && (
        <div className="side-hud" role="status" key={a.n + ':' + step + ':' + got}>
          <span className="side-hud__title">{a.title}</span>
          <span className="side-hud__line" ref={lineRef} />
        </div>
      )}
    </>
  )
}
