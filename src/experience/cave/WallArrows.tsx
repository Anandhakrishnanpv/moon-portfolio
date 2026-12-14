import { useEffect, useMemo } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { CHAMBERS, TUNNELS } from './layout'
import { KEY_CHAMBERS } from './maze'
import { field, PRIMS } from './sdf'
import { heartOpen, useMaze } from '../../stores/maze'

/**
 * Marks on the tunnels' walls (owner, 2026-12-14: "a small track or arrow mark in the wall to find the bell"): small
 * glowing arrows at shoulder height on the right-hand wall, every ~9 m, in every tunnel that leads somewhere. Until a
 * keystone is woken they point the shortest way (by the maze's steps) to the nearest keystone, from wherever you are;
 * once one is awake the Heart is open, and a second set, warm, points the way to the Heart instead.
 */
const GAP = 9 // m between marks along a tunnel
const UP = 1.5 // m over the tunnel's floor

/** For every chamber, the tunnel that is its first step toward the nearest of `goals` (breadth first from them all). */
function stepsToward(goals: number[]) {
  const next = new Map<number, { t: number; to: number }>()
  const seen = new Set(goals)
  const q = [...goals]
  while (q.length) {
    const c = q.shift()!
    for (const ti of CHAMBERS[c].links) {
      const t = TUNNELS[ti]
      const o = t.a === c ? t.b : t.a
      if (seen.has(o)) continue
      seen.add(o)
      next.set(o, { t: ti, to: c })
      q.push(o)
    }
  }
  return next
}

/** The marks along the tunnels toward `goals`: a matrix each (cave frame), on the wall found in the rock's field. */
function marks(goals: number[]) {
  const out: THREE.Matrix4[] = []
  const P = new THREE.Vector3(),
    D = new THREE.Vector3(),
    S = new THREE.Vector3(),
    Y = new THREE.Vector3(0, 1, 0),
    Q = new THREE.Vector3()
  for (const [from, step] of stepsToward(goals)) {
    const t = TUNNELS[step.t]
    const path = t.a === from ? t.path : [...t.path].reverse()
    // walk the polyline, a mark every GAP m (not within 4 m of either end: the chambers' mouths)
    let total = 0
    for (let i = 1; i < path.length; i++) total += Math.hypot(path[i][0] - path[i - 1][0], path[i][2] - path[i - 1][2])
    let along = 0
    let nextAt = Math.min(5, total / 2)
    for (let i = 1; i < path.length && nextAt < total - 4; i++) {
      const a = path[i - 1],
        b = path[i]
      const seg = Math.hypot(b[0] - a[0], b[2] - a[2])
      while (nextAt <= along + seg && nextAt < total - 4) {
        const k = (nextAt - along) / Math.max(seg, 1e-3)
        P.set(a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k + UP, a[2] + (b[2] - a[2]) * k)
        D.set(b[0] - a[0], 0, b[2] - a[2]).normalize()
        S.set(-D.z, 0, D.x) // (the right-hand wall)
        // out to the wall: where the field (negative in the air) turns to rock
        let s = -1
        for (let r = 0.5; r < 14; r += 0.2) {
          Q.copy(P).addScaledVector(S, r)
          if (field(PRIMS, Q.x, Q.y, Q.z) > 0) {
            s = r
            break
          }
        }
        if (s > 0) {
          Q.copy(P).addScaledVector(S, s - 0.4)
          out.push(new THREE.Matrix4().makeBasis(D, Y, S).setPosition(Q))
        }
        nextAt += GAP
      }
      along += seg
    }
  }
  return out
}

/** An arrow, pointing along +x, in the xy plane: a shaft and a head, 1.8 m long (seen from the driving seat). */
function arrowGeo() {
  const s = new THREE.Shape()
  s.moveTo(-0.45, -0.07)
  s.lineTo(0.12, -0.07)
  s.lineTo(0.12, -0.2)
  s.lineTo(0.45, 0)
  s.lineTo(0.12, 0.2)
  s.lineTo(0.12, 0.07)
  s.lineTo(-0.45, 0.07)
  s.closePath()
  return new THREE.ShapeGeometry(s).scale(2, 2, 1)
}

export function WallArrows() {
  const kit = useMemo(() => {
    const geo = arrowGeo()
    const make = (goals: number[], color: THREE.Color) => {
      const ms = marks(goals)
      const mat = new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })
      const mesh = new THREE.InstancedMesh(geo, mat, Math.max(1, ms.length))
      ms.forEach((m, i) => mesh.setMatrixAt(i, m))
      mesh.count = ms.length
      mesh.computeBoundingSphere()
      mesh.userData.noCollide = true
      return { mesh, mat }
    }
    const toKey = make(
      KEY_CHAMBERS.map((c) => c.id),
      new THREE.Color(0.25, 1.1, 1.6),
    )
    const toHeart = make([CHAMBERS.find((c) => c.kind === 'heart')!.id], new THREE.Color(1.6, 0.75, 0.25))
    return { geo, toKey, toHeart }
  }, [])
  useEffect(
    () => () => {
      kit.geo.dispose()
      for (const s of [kit.toKey, kit.toHeart]) {
        s.mat.dispose()
        s.mesh.dispose()
      }
    },
    [kit],
  )
  const fade = useMemo(() => ({ k: heartOpen(useMaze.getState().awake) ? 1 : 0 }), [])
  useFrame(({ clock }, dt) => {
    const open = heartOpen(useMaze.getState().awake)
    fade.k = Math.min(1, Math.max(0, fade.k + (open ? dt : -dt) * 0.8))
    const pulse = 0.75 + 0.25 * Math.sin(clock.elapsedTime * 2.2)
    kit.toKey.mat.opacity = (1 - fade.k) * pulse
    kit.toHeart.mat.opacity = fade.k * pulse
    kit.toKey.mesh.visible = fade.k < 1
    kit.toHeart.mesh.visible = fade.k > 0
  })
  return (
    <>
      <primitive object={kit.toKey.mesh} />
      <primitive object={kit.toHeart.mesh} />
    </>
  )
}
