import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { physicsQuery } from '../physics/physicsQuery'
import { cinema } from '../world/cinema'
import { createWatcher } from '../world/creature'
import { CENTRE, frameAt, newFrame } from '../world/planet'
import type { RoverPose } from '../rover/RoverVehicle'
import { chartPoint, dirToChart, R_CEIL, R_IN, RINGS } from './plan'
import { story } from '../world/story'
import { useHollow } from './progress'
import { districtAt, hollowSound, mixHollowBeds } from './sound'

/**
 * The horror director (docs/HOLLOW-MOON.md; .claude/agents/hollow-moon-horror-director.md): rare, earned,
 * systemic. Every 30–70 s inside the open hollow (never twice in quick succession), one of:
 *  - a sound with no source: steps far off, metal groaning, a door somewhere, a signal, breath close by;
 *  - a figure at the edge of sight: one of them, standing far off, watching — gone when you look straight
 *    at it (or after a few seconds);
 *  - the lights failing: the hollow's light dips and stutters, then recovers;
 *  - past the Rift, in the Forbidden Depths: gravity lets go — the rover lifts, hangs, settles.
 * Also: the lighting states (cinema.innerLight: the hollow's light level — dim while the Core is stalled,
 * full once it's restarted, flickering in a failure) and the beds' mix (inner/sound.ts).
 */
export function Director({ pose }: { pose: React.RefObject<RoverPose> }) {
  const watcher = useMemo(() => {
    const w = createWatcher()
    w.root.visible = false
    w.root.traverse((o) => void (o.castShadow = false))
    return w
  }, [])
  useEffect(() => () => watcher.dispose(), [watcher])
  const st = useRef({ next: 25, figure: 0, flicker: 0, float: 0, light: 0.85, reveal: 0, revealDone: false, pillar: 0, pillarDone: false })
  const f = useMemo(newFrame, [])
  const v = useMemo(() => ({ a: new THREE.Vector3(), b: new THREE.Vector3(), q: new THREE.Quaternion() }), [])
  const core = useHollow((s) => s.open.includes('last-descent'))

  useFrame(({ camera, clock }, rawDt) => {
    const dt = Math.min(rawDt, 0.1)
    const P = pose.current
    const s = st.current
    const inside = cinema.inner,
      open = cinema.innerOpen
    // Lighting state: stalled (dim) → restarted (full); a failure flickers it.
    const base = core ? 1.15 : 0.85
    s.light += (base - s.light) * (1 - Math.exp(-dt * 0.4))
    let flick = 1
    if (s.flicker > 0) {
      s.flicker -= dt
      flick = 0.25 + 0.75 * (Math.sin(clock.elapsedTime * 37) > 0.2 ? 1 : 0.15) * Math.min(1, Math.abs(s.flicker - 1.4))
      if (s.flicker < 0.4) flick = 1 - s.flicker
    }
    cinema.innerLight = s.light * flick
    if (!P.ready || inside <= 0) {
      watcher.root.visible = false
      return
    }
    const d = districtAt(P.position)
    mixHollowBeds(d, open)
    v.a.copy(P.position).sub(CENTRE).normalize()
    const [rho] = dirToChart([v.a.x, v.a.y, v.a.z])
    // ── The cinematic reveals (once each): leaving the rock, the eye goes down to the city below; on the
    // plaza, it goes up the Axis Pillar into the dark ──
    const rr = P.position.distanceTo(CENTRE)
    if (!s.revealDone && open > 0.5 && rr > R_IN + 20) {
      s.revealDone = true
      s.reveal = 7
      hollowSound('groan', 0, 0.5)
    }
    if (!s.pillarDone && rr < R_IN + 4 && rho < 26) {
      s.pillarDone = true
      s.pillar = 6
    }
    const shot = (t: number, total: number, at: THREE.Vector3, fov: number, peak: number) => {
      const k = Math.min(1, (total - t) / 1.6, t / 1.8)
      story.look.at.copy(at)
      story.look.w = peak * Math.max(0, k)
      story.look.fov = fov
    }
    if (s.reveal > 0) {
      s.reveal -= dt
      shot(s.reveal, 7, new THREE.Vector3(...chartPoint(70, 20, 0)), 52, 0.6)
      if (s.reveal <= 0) story.look.w = 0
    } else if (s.pillar > 0) {
      s.pillar -= dt
      shot(s.pillar, 6, new THREE.Vector3(...chartPoint(0, 0, 0, R_CEIL - 4)), 58, 0.55)
      if (s.pillar <= 0) story.look.w = 0
    }
    // The figure: visible until looked at.
    if (watcher.root.visible) {
      s.figure -= dt
      v.b.copy(watcher.root.position).sub(camera.position).normalize()
      const look = camera.getWorldDirection(v.a).dot(v.b)
      watcher.update(clock.elapsedTime, dt, camera.position, 1)
      watcher.u.uEye.value = 1.4
      if (look > 0.985 || s.figure < 0) {
        watcher.root.visible = false
        hollowSound('breath', 0, 0.6)
      }
    }
    // Gravity letting go, in the Forbidden Depths.
    if (s.float > 0) {
      s.float -= dt
      const b = physicsQuery.rover
      if (b) {
        const up = frameAt(P.position, f).up
        const m = b.mass()
        b.applyImpulse({ x: up.x * m * 1.9 * dt, y: up.y * m * 1.9 * dt, z: up.z * m * 1.9 * dt }, true)
      }
    }
    if (open < 0.9) return
    s.next -= dt
    if (s.next > 0) return
    s.next = 30 + Math.random() * 40
    const deep = rho > RINGS.forbidden - 20
    const roll = Math.random()
    if (deep && roll < 0.35) {
      s.float = 4
      hollowSound('groan', 0, 0.8)
    } else if (roll < 0.55) {
      // A figure, far off, to one side, on the ground — behind the player's line of travel a little.
      const fr = frameAt(P.position, f)
      const side = Math.random() < 0.5 ? -1 : 1
      v.b.copy(fr.east).multiplyScalar(side * (38 + Math.random() * 20)).addScaledVector(fr.south, (Math.random() - 0.5) * 50)
      const p = v.a.copy(P.position).add(v.b)
      const up = p.clone().sub(CENTRE).normalize()
      p.copy(up).multiplyScalar(110).add(CENTRE)
      watcher.root.position.copy(p)
      const toward = P.position.clone().sub(p)
      toward.addScaledVector(up, -toward.dot(up)).normalize()
      const x = new THREE.Vector3().crossVectors(up, toward).normalize()
      watcher.root.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, up, toward))
      watcher.root.visible = true
      watcher.u.uFade.value = 1
      s.figure = 6
    } else if (roll < 0.72) {
      s.flicker = 2.6
      hollowSound('groan', Math.random() * 2 - 1, 0.5)
    } else {
      const kinds = ['steps', 'groan', 'door', 'signal', 'drip', 'breath'] as const
      hollowSound(kinds[Math.floor(Math.random() * kinds.length)], Math.random() * 2 - 1, 0.8)
    }
  })
  return <primitive object={watcher.root} />
}
