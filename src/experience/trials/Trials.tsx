import { useEffect, useMemo } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { COURSES, formatTime, medalFor } from '../../content/trials'
import { GHOST_DT, useTrials, type Best } from '../../systems/trials/trials'
import { trialClock } from '../../systems/trials/clock'
import { targetOverride, type Target } from '../../systems/route/target'
import { controls } from '../../systems/input/controls'
import { useOnFoot } from '../../systems/player/onFoot'
import { useAutodrive } from '../../systems/autodrive/autopilot'
import { useReveal } from '../../stores/reveal'
import { useMissions } from '../../systems/missions/missions'
import { usePhoto } from '../../systems/photo/photo'
import { sting } from '../../systems/audio/sting'
import { arcDistance, chartPoint, frameAt, frameQuaternion, headingAt } from '../world/planet'
import type { RoverPose } from '../rover/RoverVehicle'

/**
 * Time trials (content/trials.ts, systems/trials/trials.ts), as an open-world game's: drive through a
 * course's gold start arch and a 3-2-1 countdown holds the rover; then through each gate in turn — the
 * next one glows cyan and pulses, the guide, marker and minimap lead to it (systems/route/target.ts) — and
 * back through the start, now the finish. Each gate's split is set against the best run's; the finish
 * gives the time, the medal and, when it's a new best, keeps it — with its ghost, a translucent rover
 * that drives the best run alongside the next attempt. Getting out, Esc, or wandering 170 m from the next
 * gate calls the run off. The run's clock stops while photo mode holds the world still.
 */
const GATE_R = 3.4 // m: the arch's radius
const PASS = 5.5 // m from a gate's middle (along the ground) counts as through it
const ABANDON = 170 // m

const gatePos = COURSES.map((c) => c.gates.map(([x, z]) => chartPoint(x, z)))
/** Whether each course's start will start a run (not until the rover has left it after the last). */
const armed = COURSES.map(() => true)

function abandon(title: string) {
  const s = useTrials.getState()
  if (s.course < 0) return
  controls.setLock('trial', false)
  useMissions.getState().push({ kind: 'start', number: COURSES[s.course].name, title, sub: 'Drive through its start arch to try again' })
  armed[s.course] = false
  s.stop()
}

export function Trials({ rover }: { rover: React.RefObject<RoverPose> }) {
  // ── The arches: one ring per gate, the start's gold, the rest cyan; shown as the run needs them. ──
  const arches = useMemo(() => {
    const ring = new THREE.TorusGeometry(GATE_R, 0.13, 8, 56)
    const pad = new THREE.CylinderGeometry(0.35, 0.5, 0.25, 12)
    const gold = new THREE.MeshBasicMaterial({ color: new THREE.Color(1, 0.75, 0.3).multiplyScalar(2.6), toneMapped: false })
    const cyan = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.32, 0.88, 1).multiplyScalar(2.6), toneMapped: false })
    const post = new THREE.MeshStandardMaterial({ color: '#2b2e34', metalness: 0.6, roughness: 0.5 })
    return COURSES.map((c, ci) =>
      c.gates.map((_, gi) => {
        const p = gatePos[ci][gi]
        const next = gatePos[ci][(gi + 1) % c.gates.length]
        const f = frameAt(p)
        const h = headingAt(f, next.clone().sub(p))
        const g = new THREE.Group()
        g.position.copy(p)
        g.quaternion.copy(frameQuaternion(f)).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), h + Math.PI / 2))
        const m = new THREE.Mesh(ring, gi === 0 ? gold : cyan)
        m.position.y = GATE_R + 0.1
        const l = new THREE.Mesh(pad, post)
        l.position.set(-GATE_R, 0.12, 0)
        const r = new THREE.Mesh(pad, post)
        r.position.set(GATE_R, 0.12, 0)
        g.add(m, l, r)
        return { g, ring: m }
      }),
    )
  }, [])
  const mats = useMemo(() => {
    const first = arches[0][0].ring.material as THREE.MeshBasicMaterial
    const second = arches[0][1].ring.material as THREE.MeshBasicMaterial
    return {
      gold: first,
      cyan: second,
      dim: new THREE.MeshBasicMaterial({ color: new THREE.Color(0.32, 0.88, 1).multiplyScalar(0.6), toneMapped: false, transparent: true, opacity: 0.55 }),
    }
  }, [arches])

  // ── The ghost: a translucent rover of simple shapes. ──
  const ghost = useMemo(() => {
    const m = new THREE.MeshBasicMaterial({
      color: new THREE.Color(0.35, 0.85, 1).multiplyScalar(1.2),
      transparent: true,
      opacity: 0.28,
      depthWrite: false,
      toneMapped: false,
    })
    const g = new THREE.Group()
    const body = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.55, 1.6), m)
    body.position.y = 0.95
    const mast = new THREE.Mesh(new THREE.BoxGeometry(0.15, 1.1, 0.15), m)
    mast.position.set(0.9, 1.75, 0.4)
    const dish = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.15, 0.25, 16), m)
    dish.position.set(-0.6, 1.7, -0.3)
    g.add(body, mast, dish)
    const wheel = new THREE.CylinderGeometry(0.3, 0.3, 0.28, 14).rotateX(Math.PI / 2)
    for (const x of [-1.25, 0, 1.25])
      for (const z of [-0.95, 0.95]) {
        const w = new THREE.Mesh(wheel, m)
        w.position.set(x, 0.3, z)
        g.add(w)
      }
    g.scale.setScalar(1e-6)
    return g
  }, [])

  const run = useMemo(
    () => ({
      ghost: [] as number[],
      lastSample: 0,
      lastCount: -1,
      target: { key: -1000, pos: new THREE.Vector3(), title: '', station: -1, kind: 'gate' } as Target,
      v: new THREE.Vector3(),
      f: new THREE.Vector3(),
    }),
    [],
  )

  // The guide leads to the next gate while a run is on.
  useEffect(() => {
    targetOverride.get = () => {
      const s = useTrials.getState()
      if (s.course < 0) return null
      const c = COURSES[s.course]
      const gi = s.gate % c.gates.length
      run.target.key = -1000 - s.course * 20 - s.gate
      run.target.pos.copy(gatePos[s.course][gi])
      run.target.title = s.gate >= c.gates.length ? 'Finish' : `Gate ${s.gate} / ${c.gates.length - 1}`
      return run.target
    }
    return () => void (targetOverride.get = null)
  }, [run])

  // Esc calls a run off.
  useEffect(
    () =>
      controls.onPress((a) => {
        const s = useTrials.getState()
        if (a === 'exit' && s.course >= 0) abandon('Trial abandoned')
      }),
    [],
  )

  useFrame((_, rawDt) => {
    const dt = Math.min(rawDt, 0.1)
    const s = useTrials.getState()
    if (!usePhoto.getState().on) trialClock.now += dt
    const now = trialClock.now
    const p = rover.current
    const foot = useOnFoot.getState().onFoot
    showArches(arches, s, mats, now)
    if (!p.ready || useReveal.getState().stage !== 'done') return

    if (s.phase === 'idle') {
      if (foot) return
      COURSES.forEach((_, ci) => {
        const d = arcDistance(p.position, gatePos[ci][0])
        if (d > 22) armed[ci] = true // (left the start: it can start again)
        if (armed[ci] && d < PASS && Math.abs(p.speed) > 0.6 && useTrials.getState().phase === 'idle') {
          armed[ci] = false
          run.ghost = []
          run.lastSample = 0
          run.lastCount = -1
          useTrials.getState().begin(ci, now)
          useAutodrive.getState().set(false)
          controls.setLock('trial', true)
        }
      })
      return
    }

    const c = COURSES[s.course]
    if (foot) return abandon('Trial abandoned')
    if (useAutodrive.getState().on) useAutodrive.getState().set(false) // (no autodrive in a trial)

    if (s.phase === 'countdown') {
      const left = Math.ceil(s.countdownEnd - now)
      if (left !== run.lastCount && left > 0) {
        run.lastCount = left
        sting('count')
      }
      if (now >= s.countdownEnd) {
        controls.setLock('trial', false)
        s.go(now)
        sting('go')
      }
      return
    }

    // Running.
    const elapsed = now - s.start
    // The ghost: the rover's position and heading every GHOST_DT s.
    while (run.lastSample <= elapsed) {
      run.lastSample += GHOST_DT
      run.ghost.push(...p.position.toArray().map((x) => Math.round(x * 100) / 100), ...p.forward.toArray().map((x) => Math.round(x * 1000) / 1000))
    }
    const best = s.best[c.id]
    showGhost(ghost, best, elapsed, run)

    const gi = s.gate % c.gates.length
    const d = arcDistance(p.position, gatePos[s.course][gi])
    if (d > ABANDON) return abandon('Lost the course')
    if (d < PASS) {
      s.pass(now)
      if (s.gate < c.gates.length) {
        sting('gate')
        return
      }
      // The finish.
      const time = elapsed
      const fin = useTrials.getState()
      const better = !best || time < best.time
      const medal = medalFor(c, time)
      if (better) fin.record(s.course, { time, splits: fin.splits, ghost: run.ghost } satisfies Best)
      sting('passed')
      useMissions.getState().push({
        kind: 'passed',
        number: `Time trial · ${c.name}`,
        title: medal ? `${medal[0].toUpperCase()}${medal.slice(1)} medal` : 'Finished',
        sub: `${formatTime(time)}${better ? (best ? ' · New best' : ' · First run') : ` · Best ${formatTime(best!.time)}`}${medal === 'gold' ? '' : ` · Next medal at ${formatTime(c.medals[medal === 'silver' ? 0 : medal === 'bronze' ? 1 : 2])}`}`,
      })
      ghost.scale.setScalar(1e-6)
      fin.stop()
    }
  })

  return (
    <>
      {arches.flat().map((a, i) => (
        <primitive key={i} object={a.g} />
      ))}
      <primitive object={ghost} />
    </>
  )
}

/** Shows the arches the moment needs: every course's start when none is on; in a run, the next gate
 * (pulsing), the one after (dim), and the start as the finish once every gate is passed. */
function showArches(
  arches: { g: THREE.Group; ring: THREE.Mesh }[][],
  s: ReturnType<typeof useTrials.getState>,
  mats: { gold: THREE.Material; cyan: THREE.Material; dim: THREE.Material },
  now: number,
) {
  arches.forEach((gates, ci) =>
    gates.forEach((a, gi) => {
      let show = false
      let mat = mats.cyan
      if (s.course < 0) {
        show = gi === 0
        mat = mats.gold
      } else if (ci === s.course) {
        const n = gates.length
        if (s.phase === 'countdown') {
          show = gi === 0 || gi === 1
          mat = gi === 0 ? mats.gold : mats.dim
        } else if (s.gate >= n) {
          show = gi === 0
          mat = mats.gold
        } else {
          show = gi === s.gate || gi === s.gate + 1 || (gi === 0 && s.gate === n - 1)
          mat = gi === s.gate ? mats.cyan : gi === 0 ? mats.gold : mats.dim
        }
      }
      // (scaled to nothing, not hidden: hidden objects aren't precompiled behind the loader)
      a.g.scale.setScalar(show ? 1 : 1e-6)
      a.ring.material = mat
      a.ring.scale.setScalar(s.course >= 0 && mat === mats.cyan ? 1 + 0.05 * Math.sin(now * 6) : 1)
    }),
  )
}

const gq = new THREE.Vector3(),
  gf = new THREE.Vector3(),
  gu = new THREE.Vector3(),
  gm = new THREE.Matrix4()
/** The best run's ghost at `elapsed` s into this one (between its samples). */
function showGhost(ghost: THREE.Group, best: Best | undefined, elapsed: number, run: { v: THREE.Vector3; f: THREE.Vector3 }) {
  if (!best || best.ghost.length < 12) {
    ghost.scale.setScalar(1e-6)
    return
  }
  const n = best.ghost.length / 6
  const k = Math.min(n - 1.001, elapsed / GHOST_DT)
  const i = Math.floor(k),
    a = k - i
  const g = best.ghost
  const o0 = i * 6,
    o1 = Math.min(n - 1, i + 1) * 6
  run.v.set(g[o0] + (g[o1] - g[o0]) * a, g[o0 + 1] + (g[o1 + 1] - g[o0 + 1]) * a, g[o0 + 2] + (g[o1 + 2] - g[o0 + 2]) * a)
  run.f.set(g[o0 + 3] + (g[o1 + 3] - g[o0 + 3]) * a, g[o0 + 4] + (g[o1 + 4] - g[o0 + 4]) * a, g[o0 + 5] + (g[o1 + 5] - g[o0 + 5]) * a).normalize()
  gu.copy(frameAt(run.v).up)
  gq.crossVectors(run.f, gu).normalize() // (right)
  gf.crossVectors(gu, gq) // forward, square to up
  gm.makeBasis(gf, gu, gq) // (the model: x forward, y up, z right = forward × up)
  ghost.position.copy(run.v)
  ghost.quaternion.setFromRotationMatrix(gm)
  ghost.scale.setScalar(elapsed / GHOST_DT < n ? 1 : 1e-6)
}
