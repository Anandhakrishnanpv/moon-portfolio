import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { CENTRE, groundPoint } from './planet'
import { cinema } from './cinema'
import { story } from './story'
import { createWatcher } from './creature'
import { worldEvent } from '../../systems/audio/worldAudio'
import type { RoverPose } from '../rover/pose'

/**
 * Things that happen on the moon, now and then, unannounced — easy to miss, never explained:
 *  - lights: a few green-white lights hanging low over the horizon, drifting, then gone;
 *  - a streak: a small saucer crossing the sky, fast and silent but for a hiss;
 *  - a watcher: a tall figure standing some way off, looking at you. Go toward it and it is gone — and for
 *    a moment the world bends (a touch of the hallucination: world/story.ts);
 *  - a whisper on the radio;
 *  - a tremor: the ground shivers, a deep rumble.
 * One every ~70–160 s, never while in the cave or the encounter. (Dev: `__moonEvent('watcher')`.)
 */
type Kind = 'lights' | 'streak' | 'watcher' | 'whisper' | 'tremor'
const KINDS: Kind[] = ['lights', 'streak', 'watcher', 'whisper', 'tremor', 'watcher', 'lights']

function glowTexture() {
  const c = document.createElement('canvas')
  c.width = c.height = 64
  const g = c.getContext('2d')!
  const r = g.createRadialGradient(32, 32, 0, 32, 32, 32)
  r.addColorStop(0, 'rgba(255,255,255,1)')
  r.addColorStop(0.2, 'rgba(255,255,255,0.5)')
  r.addColorStop(1, 'rgba(255,255,255,0)')
  g.fillStyle = r
  g.fillRect(0, 0, 64, 64)
  return new THREE.CanvasTexture(c)
}

export function MoonEvents({ pose }: { pose: React.RefObject<RoverPose> }) {
  const tex = useMemo(glowTexture, [])
  const lights = useMemo(
    () =>
      Array.from({ length: 5 }, (_, i) => {
        const s = new THREE.Sprite(
          new THREE.SpriteMaterial({
            map: tex,
            color: i % 2 ? new THREE.Color(0.7, 1.4, 0.5) : new THREE.Color(1.3, 1.4, 1.2),
            blending: THREE.AdditiveBlending,
            depthWrite: false,
            toneMapped: false,
            transparent: true,
          }),
        )
        s.scale.setScalar(1e-6)
        return s
      }),
    [tex],
  )
  // The streaking saucer: a dark disc, a rim of lights.
  const saucer = useMemo(() => {
    const g = new THREE.Group()
    const prof = [
      [0.01, -0.3],
      [1.6, -0.2],
      [2.4, 0],
      [1.6, 0.25],
      [0.9, 0.55],
      [0.01, 0.6],
    ].map(([r, y]) => new THREE.Vector2(r, y))
    g.add(new THREE.Mesh(new THREE.LatheGeometry(prof, 48), new THREE.MeshStandardMaterial({ color: 0x3a3f45, metalness: 0.8, roughness: 0.35 })))
    g.add(
      new THREE.Mesh(
        new THREE.TorusGeometry(2.4, 0.06, 6, 48).rotateX(Math.PI / 2),
        new THREE.MeshBasicMaterial({ color: new THREE.Color(2.4, 1.8, 1), toneMapped: false }),
      ),
    )
    g.scale.setScalar(1e-6)
    return g
  }, [])
  const watcher = useMemo(createWatcher, [])
  useEffect(
    () => () => {
      for (const l of lights) l.material.dispose()
      tex.dispose()
      saucer.traverse((o) => {
        const m = o as THREE.Mesh
        if (m.isMesh) {
          m.geometry.dispose()
          ;(m.material as THREE.Material).dispose()
        }
      })
      watcher.dispose()
    },
    [lights, tex, saucer, watcher],
  )

  const st = useRef({
    next: 70 + Math.random() * 60,
    kind: null as Kind | null,
    t: 0,
    dir: new THREE.Vector3(),
    a: new THREE.Vector3(),
    b: new THREE.Vector3(),
    gone: -1,
    seeds: [] as number[],
    forced: undefined as Kind | undefined,
  })
  useEffect(() => {
    if (!import.meta.env.DEV) return
    const w = window as unknown as { __moonEvent?: (k: Kind) => void; __moonEvents?: unknown }
    w.__moonEvent = (k) => void ((st.current.next = 0), (st.current.forced = k))
    w.__moonEvents = { st: st.current, watcher, lights, saucer }
  }, [watcher, lights, saucer])

  useFrame(({ clock, camera }, rawDt) => {
    const dt = Math.min(rawDt, 0.1)
    const t = clock.elapsedTime
    // The hallucination wears off: ~10 s from the watcher's 0.75 to nothing. (Its fade lived in the cave's
    // director, world/Cave.tsx, archived with the underground on 2026-11-28; since then it never ended.)
    if (story.trip > 0 && story.phase !== 'encounter' && story.phase !== 'trip') story.trip = Math.max(0, story.trip - dt * 0.075)
    const P = pose.current
    const s = st.current
    if (!P.ready) return
    const up = P.frame.up
    const busy = cinema.cave > 0.05 || story.phase === 'encounter' || story.phase === 'trip' || story.phase === 'wake'
    // ── Start one ──
    if (!s.kind) {
      s.next -= dt
      if (s.next > 0 || busy) return
      s.kind = s.forced ?? KINDS[Math.floor(Math.random() * KINDS.length)]
      s.forced = undefined
      s.t = 0
      s.gone = -1
      // A direction off to one side of where the player is heading (seen if they look; not shoved at them).
      const side = Math.random() < 0.5 ? -1 : 1
      const ang = side * (0.6 + Math.random() * 1.2)
      s.dir.copy(P.forward).applyAxisAngle(up, ang).normalize()
      if (s.kind === 'lights') {
        s.a.copy(P.position).addScaledVector(s.dir, 75)
        s.seeds = lights.map(() => Math.random())
      } else if (s.kind === 'streak') {
        const across = new THREE.Vector3().crossVectors(up, s.dir)
        s.a.copy(camera.position).addScaledVector(s.dir, 260).addScaledVector(up, 120).addScaledVector(across, -260)
        s.b.copy(camera.position).addScaledVector(s.dir, 220).addScaledVector(up, 70).addScaledVector(across, 260)
      } else if (s.kind === 'watcher') {
        // On the ground ~27 m off (just this side of the horizon on so small a moon), facing the player.
        s.a.copy(P.position).addScaledVector(s.dir, 27)
        groundPoint(s.a, s.a)
        const wu = s.a.clone().sub(CENTRE).normalize()
        const toP = P.position.clone().sub(s.a)
        toP.addScaledVector(wu, -toP.dot(wu)).normalize()
        watcher.root.position.copy(s.a)
        watcher.root.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3().crossVectors(wu, toP), wu, toP))
        watcher.root.visible = true
        watcher.u.uFade.value = 1
      }
      worldEvent(s.kind === 'watcher' ? 'presence' : s.kind)
    }
    // ── Play it ──
    s.t += dt
    let done = false
    if (s.kind === 'lights') {
      // Hanging over the horizon, drifting in a loose cluster, blinking, then out one by one.
      lights.forEach((l, i) => {
        const k = s.seeds[i]
        const off = Math.max(0, Math.min(1, (11 - s.t - k * 2) / 0.4))
        const on = Math.min(1, s.t / 0.8) * off
        const p = l.position.copy(s.a).addScaledVector(up, 7 + k * 5 + Math.sin(t * 0.7 + k * 9) * 0.8)
        p.addScaledVector(new THREE.Vector3().crossVectors(up, s.dir), (k - 0.5) * 14 + Math.sin(t * 0.4 + k * 5) * 2)
        const blink = 0.6 + 0.4 * Math.sin(t * (2 + k * 3) + k * 10)
        l.scale.setScalar(on > 0.01 ? 2.6 * blink : 1e-6)
        l.material.opacity = on
      })
      done = s.t > 13
    } else if (s.kind === 'streak') {
      const u = s.t / 3.2
      saucer.position.copy(s.a).lerp(s.b, u)
      saucer.lookAt(s.b)
      saucer.scale.setScalar(u < 1 ? 1 : 1e-6)
      done = u >= 1
    } else if (s.kind === 'watcher') {
      const d = P.position.distanceTo(watcher.root.position)
      // It stays until you come for it (or tire of looking); then it is gone, and the world bends.
      if (s.gone < 0 && (d < 14 || s.t > 45)) {
        s.gone = s.t
        if (d < 14) {
          story.trip = Math.max(story.trip, 0.75)
          worldEvent('vanish')
        }
      }
      const fade = s.gone < 0 ? 1 : Math.max(0, 1 - (s.t - s.gone) / 1.6)
      watcher.u.uFade.value = fade
      watcher.u.uEye.value = 1.2 * fade
      watcher.update(t, dt, camera.position, 0.8)
      done = fade <= 0
      if (done) watcher.root.visible = false
    } else if (s.kind === 'tremor') {
      cinema.shake = Math.max(0, Math.sin(Math.min(1, s.t / 3) * Math.PI)) * 0.06
      done = s.t > 3
      if (done) cinema.shake = 0
    } else done = s.t > 4
    if (done) {
      s.kind = null
      s.next = 70 + Math.random() * 90
      for (const l of lights) l.scale.setScalar(1e-6)
    }
  })

  return (
    <>
      {lights.map((l, i) => (
        <primitive key={i} object={l} />
      ))}
      <primitive object={saucer} />
      <primitive object={watcher.root} visible={false} />
    </>
  )
}
