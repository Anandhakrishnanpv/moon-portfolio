import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { CENTRE } from '../world/planet'
import type { RoverPose } from '../rover/RoverVehicle'
import { chartPoint, R_CEIL, R_IN, THROAT } from './plan'
import { axial } from './throat'
import { createKitMats } from './kit'
import { chartFrame, clear } from './city/cityKit'
import { room } from './eco/util'
import { glyphMaterial, inscribe, STONES, WRITTEN } from './glyphs'
import { dressGroup } from './surface'
import { StaticColliders } from './StaticColliders'
import { useHollow } from './progress'

/**
 * The writing that belongs to no chamber (inner/glyphs.ts): rings of it set in the Arrival Plaza, a line wound
 * up the Axis Pillar, great circles of it cut across the rock overhead, and twelve standing stones beside the
 * roads. Draw up to a stone and what can be made of it is read to you.
 */
function frame(rho: number, th: number, lift: number, radius = R_IN, down = false) {
  const p = new THREE.Vector3(...chartPoint(rho, th, lift, radius))
  const up = p.clone().sub(CENTRE).normalize()
  const out = new THREE.Vector3(...chartPoint(rho + 1, th, lift, radius)).sub(p)
  out.addScaledVector(up, -out.dot(up)).normalize()
  const side = new THREE.Vector3().crossVectors(out, up)
  if (down) return new THREE.Matrix4().makeBasis(side.negate(), out, up.negate()).setPosition(p)
  return new THREE.Matrix4().makeBasis(side, out, up).setPosition(p)
}

export function Inscriptions({ pose }: { pose: React.RefObject<RoverPose> }) {
  const built = useMemo(() => {
    const uT = { value: 0 }
    const mats = createKitMats()
    const near = glyphMaterial(uT, new THREE.Vector3(1.0, 0.8, 0.56), 30, 0.02)
    const far = glyphMaterial(uT, new THREE.Vector3(0.75, 0.86, 1.0), 90, 0.1)
    const root = new THREE.Group()
    const cut = (gs: THREE.BufferGeometry[], m: THREE.Material) => {
      const g = mergeGeometries(gs)!
      gs.forEach((x) => x.dispose())
      const mesh = new THREE.Mesh(g, m)
      mesh.renderOrder = 2
      root.add(mesh)
    }
    // the plaza's rings
    const all = Object.values(WRITTEN)
    cut(
      [
        [18.9, 0.95, STONES[0] + ' ' + STONES[1] + ' '],
        [24.6, 1.1, STONES[10] + ' ' + STONES[4] + ' ' + STONES[5] + ' '],
      ].map(([rr, size, text]) =>
        inscribe(text as string, size as number, (i, n) => frame(rr as number, (i / n) * 360, 0.1)),
      ),
      near,
    )
    // up the pillar: a line wound five times round it
    {
      const text = all.slice(0, 9).join(' ')
      const q = new THREE.Vector3(),
        q2 = new THREE.Vector3()
      cut(
        [
          inscribe(text, 1.25, (i, n) => {
            const a = (i / n) * Math.PI * 2 * 5.4
            const r = R_IN + 3 + (i / n) * 30
            axial(a, THROAT.pillarR + 0.75, r, q)
            const ax = axial(a, 0, r, new THREE.Vector3())
            const out = q.clone().sub(ax).normalize()
            const up = ax.sub(CENTRE).normalize()
            q2.crossVectors(up, out)
            return new THREE.Matrix4().makeBasis(q2, up, out).setPosition(q)
          }),
        ],
        near,
      )
    }
    // across the rock overhead
    cut(
      [
        [52, 7, 'you were expected you were expected '],
        [78, 4.6, all.slice(9, 14).join(' ') + ' '],
        [118, 6, STONES[2] + ' ' + STONES[3] + ' ' + STONES[11] + ' '],
      ].map(([rr, size, text]) =>
        inscribe(text as string, size as number, (i, n) => frame(rr as number, (i / n) * 360, -0.6, R_CEIL, true)),
      ),
      far,
    )
    // the standing stones
    const spots: { p: THREE.Vector3; text: string; done: boolean }[] = []
    const hulls: Float32Array[] = []
    const frames: number[][] = []
    const lines: THREE.BufferGeometry[] = []
    const stones = new THREE.Group()
    const WANT: [number, number][] = [[38, 20], [60, 75], [58, 150], [70, 230], [88, 310], [104, 35], [150, 95], [150, 20], [172, 150], [246, 250], [252, 40], [300, 150]]
    WANT.forEach(([rho, th], i) => {
      // (the nearest clear ground to where it's wanted)
      let best: [number, number] | null = null
      for (let k = 0; k < 160 && !best; k++) {
        const a = k * 2.4,
          d = 0.9 * Math.sqrt(k) * 1.6
        const r2 = rho + Math.cos(a) * d,
          t2 = th + (Math.sin(a) * d * 57.3) / (R_IN * Math.sin(rho / R_IN))
        if (clear(r2, t2, 2) && room(r2, t2) > 1.6) best = [r2, t2]
      }
      if (!best) return
      const M = chartFrame(best[0], best[1], -0.3, (i % 5) * 0.3 - 0.6)
      const add = (g: THREE.BufferGeometry, m: THREE.Material, solid = false) => {
        g.applyMatrix4(new THREE.Matrix4().makeRotationZ(((i % 3) - 1) * 0.05))
        const mesh = new THREE.Mesh(g, m)
        mesh.applyMatrix4(M)
        mesh.castShadow = mesh.receiveShadow = true
        stones.add(mesh)
        if (solid) {
          const c = g.clone().applyMatrix4(M)
          hulls.push(new Float32Array(c.getAttribute('position').array))
          c.dispose()
        }
      }
      add(new THREE.CylinderGeometry(2.0, 2.4, 0.9, 9).translate(0, 0.35, 0), mats.worn, true)
      add(new THREE.CylinderGeometry(0.9, 1.45, 7.6, 4, 5).rotateY(Math.PI / 4).scale(1.75, 1, 0.5).translate(0, 4.4, 0), mats.stone, true)
      add(new THREE.BoxGeometry(2.45, 0.28, 0.85).translate(0, 8.3, 0), mats.gold)
      const words = STONES[i].split(' ')
      const rows: string[] = ['']
      for (const w of words) {
        if ((rows[rows.length - 1] + ' ' + w).length > 11) rows.push(w)
        else rows[rows.length - 1] = (rows[rows.length - 1] + ' ' + w).trim()
      }
      const size = Math.min(0.19, 5.4 / rows.length / 2.1, 1.95 / Math.max(...rows.map((r) => r.length)))
      rows.forEach((row, j) =>
        lines.push(
          inscribe(row, size * 1.7, (c, n) => {
            const y = 7.0 - j * size * 2.1
            const hz = (0.9 + (1.45 - 0.9) * (1 - (y - 0.6) / 7.6)) * 0.7071 * 0.5
            return M.clone()
              .multiply(new THREE.Matrix4().makeRotationZ(((i % 3) - 1) * 0.05))
              .multiply(new THREE.Matrix4().makeRotationX(-0.026).setPosition((c - (n - 1) / 2) * size * 1.05, y, hz + 0.03))
          }),
        ),
      )
      spots.push({ p: new THREE.Vector3().setFromMatrixPosition(M), text: STONES[i], done: false })
      frames.push(M.toArray())
    })
    if (lines.length) cut(lines, near)
    dressGroup(stones)
    root.add(stones)
    return { root, uT, spots, hulls, frames, mats, near, far }
  }, [])
  useEffect(
    () => () => {
      built.root.traverse((o) => (o as THREE.Mesh).geometry?.dispose())
      for (const m of [...Object.values(built.mats), built.near, built.far]) m.dispose()
    },
    [built],
  )
  useEffect(() => {
    const w = window as unknown as { __inner?: { stones?: number[][] } }
    if (import.meta.env.DEV && w.__inner) w.__inner.stones = built.frames
  }, [built])
  const tick = useRef(0)
  useFrame(({ clock }, dt) => {
    built.uT.value = clock.elapsedTime
    tick.current -= dt
    if (tick.current > 0 || !pose.current.ready) return
    tick.current = 0.3
    for (const s of built.spots) {
      if (s.done || s.p.distanceTo(pose.current.position) > 9) continue
      s.done = true
      useHollow.getState().say('The stone reads', s.text.charAt(0).toUpperCase() + s.text.slice(1))
    }
  })
  return (
    <>
      <primitive object={built.root} />
      <StaticColliders hulls={built.hulls} />
    </>
  )
}
