import { useEffect, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { CENTRE, PLANET_R } from '../experience/world/planet'
import { GPU } from './gpu'
import { useReveal } from '../stores/reveal'
import { useMap } from '../systems/map/pauseMap'

/**
 * A phone's processor is several times slower than a laptop's, and three.js spends most of a frame on the scene
 * graph: every object's matrix made again and every object submitted, seen or not (on computers too, toward 144 FPS):
 *  - hidden branches aren't walked, and an object that hasn't moved keeps its matrix (the numbers it was made
 *    from are compared, cheaper than making it);
 *  - what can't be seen isn't submitted: under this small moon's horizon, or a speck on a phone's screen. By
 *    layers, so whatever else shows and hides things is left alone; a slice of the scene a frame.
 */
type Memo = THREE.Object3D & { __m?: Float64Array }
function slimMatrices() {
  const proto = THREE.Object3D.prototype
  proto.updateMatrixWorld = function (this: Memo, force?: boolean) {
    if (!this.visible) {
      this.matrixWorldNeedsUpdate = true // (made, and its children's, when it's next shown)
      return
    }
    if (this.matrixAutoUpdate) {
      const p = this.position,
        q = this.quaternion,
        s = this.scale
      const m = this.__m
      if (!m) {
        this.__m = new Float64Array([p.x, p.y, p.z, q.x, q.y, q.z, q.w, s.x, s.y, s.z])
        this.updateMatrix()
      } else if (m[0] !== p.x || m[1] !== p.y || m[2] !== p.z || m[3] !== q.x || m[4] !== q.y || m[5] !== q.z || m[6] !== q.w || m[7] !== s.x || m[8] !== s.y || m[9] !== s.z) {
        m[0] = p.x
        m[1] = p.y
        m[2] = p.z
        m[3] = q.x
        m[4] = q.y
        m[5] = q.z
        m[6] = q.w
        m[7] = s.x
        m[8] = s.y
        m[9] = s.z
        this.updateMatrix()
      }
    }
    if (this.matrixWorldNeedsUpdate || force) {
      if (this.matrixWorldAutoUpdate) {
        if (this.parent === null) this.matrixWorld.copy(this.matrix)
        else this.matrixWorld.multiplyMatrices(this.parent.matrixWorld, this.matrix)
      }
      this.matrixWorldNeedsUpdate = false
      force = true
    }
    const c = this.children
    for (let i = 0, l = c.length; i < l; i++) c[i].updateMatrixWorld(force)
  }
}
slimMatrices()

const GROUND = PLANET_R - 12 // (lower than the ground between: the real horizon is nearer)
const SMALL = GPU.mobile ? 0.007 : 0.0035 // radius over distance: a speck (five of a phone's points, two or three of a monitor's)
const c = new THREE.Vector3()
const e = new THREE.Vector3()

export function MobileScene() {
  const scene = useThree((s) => s.scene)
  const list = useRef<{ o: THREE.Mesh; mask: number }[]>([])
  const st = useRef({ at: 0, next: 0 })
  useEffect(
    () => () => {
      for (const k of list.current) if (k.o.layers.mask === 0) k.o.layers.mask = k.mask
    },
    [],
  )
  useFrame(({ camera }, dt) => {
    // (from once every shader is compiled: the dive from orbit, before the start, sees the whole world too)
    const rv = useReveal.getState()
    if ((rv.stage !== 'done' && !rv.compiled) || useMap.getState().open) return
    const s = st.current
    // The list, made again now and then (stations, machines and chunks come and go).
    if ((s.next -= dt) <= 0) {
      s.next = 4
      const known = new Map(list.current.map((k) => [k.o, k.mask]))
      const now: typeof list.current = []
      scene.traverseVisible((x) => {
        const o = x as THREE.Mesh
        if (!o.isMesh || !o.frustumCulled || (o as THREE.InstancedMesh).isInstancedMesh || (o as THREE.SkinnedMesh).isSkinnedMesh || (o as unknown as { isBatchedMesh?: boolean }).isBatchedMesh) return
        if (!known.has(o) && o.layers.mask === 0) return
        now.push({ o, mask: known.get(o) ?? o.layers.mask })
        known.delete(o)
      })
      // (gone from sight: handed back as it was)
      for (const [o, mask] of known) if (o.layers.mask === 0) o.layers.mask = mask
      list.current = now
      s.at = 0
    }
    const L = list.current
    if (!L.length) return
    e.copy(camera.position).sub(CENTRE)
    const er = e.length()
    const mine = Math.acos(Math.min(1, GROUND / Math.max(GROUND, er)))
    // (high over the ground — the dive from orbit, the tour's flights — a part a few pixels across is a speck too,
    // and the camera moves fast: the whole list looked at in a few frames)
    const high = er - PLANET_R > 25
    const small = high ? SMALL * 3 : SMALL
    for (let n = Math.ceil(L.length / (high ? 5 : 18)); n > 0; n--) {
      const k = L[s.at++ % L.length]
      const g = k.o.geometry
      if (!g.boundingSphere) g.computeBoundingSphere()
      const bs = g.boundingSphere
      if (!bs || !Number.isFinite(bs.radius) || bs.radius === 0) continue
      c.copy(bs.center).applyMatrix4(k.o.matrixWorld)
      const r = bs.radius * k.o.matrixWorld.getMaxScaleOnAxis()
      const d = c.distanceTo(camera.position)
      let out = d > r && r / d < small
      if (!out && er > PLANET_R - 8) {
        c.sub(CENTRE)
        const cr = c.length()
        const top = cr + r
        // (near the ground only: not the sky's things, nor what's inside the moon)
        if (cr > PLANET_R - 8 && cr < PLANET_R * 2) out = c.angleTo(e) - Math.asin(Math.min(1, r / cr)) > mine + Math.acos(Math.min(1, GROUND / Math.max(GROUND, top)))
      }
      k.o.layers.mask = out ? 0 : k.mask
    }
  })
  return null
}
