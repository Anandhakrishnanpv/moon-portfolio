import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { CuboidCollider, RigidBody, type RapierRigidBody } from '@react-three/rapier'
import * as THREE from 'three'
import { useCave } from '../../stores/cave'
import { caveRockMaterial } from './caveMaterial'
import { BAKE_SCALE, LAMP_GAP, SHAFT_R } from './consts'
import { cavePad, DEPTH_A, lift, liftMouth, PLATFORM_R, updateLift } from './lift'

/**
 * The lift (lift.ts), drawn: the platform with the rover's deck, its two arms riding the rails; the shaft under
 * the mouth — rock walls in 8 m rings, each seam hidden under a steel band and a ring of amber lamps, two rails
 * up its sides — looping past while the caves load; and the same lamps and rails up the caves' own shaft.
 * The platform is solid (a kinematic body following it), so the rover's wheels stand on it.
 */
const SEG = LAMP_GAP
const N_SEG = Math.ceil((DEPTH_A + 14) / SEG) + 1
const AMBER = new THREE.Color(1.6, 0.8, 0.25)
// (the lamps' light baked into the walls: the same light as the caves' shaft, layout.ts LAMP_COL / LAMP_RANGE)
const LAMP_COL = [0.9, 0.55, 0.2],
  LAMP_RANGE = 8

/** One ring of shaft wall, SEG high, facing in: rock with relief that repeats exactly from one ring to the next. */
function wallGeometry() {
  const g = new THREE.CylinderGeometry(SHAFT_R, SHAFT_R, SEG, 56, 10, true)
  g.translate(0, SEG / 2, 0)
  const pos = g.attributes.position as THREE.BufferAttribute
  const TAU = Math.PI * 2
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i),
      y = pos.getY(i),
      z = pos.getZ(i)
    const a = Math.atan2(z, x)
    const v = (y / SEG) * TAU
    // periodic in the angle and the height: the rings tile with no seam in the relief
    const n =
      0.22 * Math.sin(3 * a + 2 * v + 0.7) +
      0.14 * Math.sin(7 * a - v + 2.1) +
      0.09 * Math.sin(13 * a + 3 * v + 4.4) +
      0.05 * Math.sin(23 * a - 4 * v + 1.3)
    const r = SHAFT_R + n + (y < 0.4 || y > SEG - 0.4 ? 0 : 0.0)
    pos.setXYZ(i, Math.cos(a) * r, y, Math.sin(a) * r)
  }
  // facing in
  const idx = g.index!
  for (let i = 0; i < idx.count; i += 3) {
    const t = idx.getX(i + 1)
    idx.setX(i + 1, idx.getX(i + 2))
    idx.setX(i + 2, t)
  }
  g.computeVertexNormals()
  // the lamps' light: a ring at the foot and the top of every segment
  const nrm = g.attributes.normal as THREE.BufferAttribute
  const bake = new Float32Array(pos.count * 3)
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i),
      y = pos.getY(i),
      z = pos.getZ(i)
    let r = 0.034,
      gg = 0.038,
      b = 0.048
    for (const ly of [0, SEG]) {
      const dx = -x,
        dy = ly - y,
        dz = -z
      const d2 = dx * dx + dy * dy + dz * dz
      const d = Math.sqrt(d2)
      if (d > LAMP_RANGE) continue
      const lam = Math.max(0, (dx * nrm.getX(i) + dy * nrm.getY(i) + dz * nrm.getZ(i)) / d) * 0.8 + 0.2
      const q = d / LAMP_RANGE
      const ref = LAMP_RANGE * 0.2
      const k = (lam * (1 - q ** 4) ** 2) / (1 + d2 / (ref * ref))
      r += LAMP_COL[0] * k
      gg += LAMP_COL[1] * k
      b += LAMP_COL[2] * k
    }
    bake[i * 3] = r / BAKE_SCALE
    bake[i * 3 + 1] = gg / BAKE_SCALE
    bake[i * 3 + 2] = b / BAKE_SCALE
  }
  g.setAttribute('bake', new THREE.BufferAttribute(bake, 3))
  return g
}

function useKit() {
  const kit = useMemo(() => {
    const steel = new THREE.MeshStandardMaterial({ color: 0x5a5e64, roughness: 0.42, metalness: 0.85 })
    const dark = new THREE.MeshStandardMaterial({ color: 0x23262a, roughness: 0.6, metalness: 0.7 })
    const hazard = new THREE.MeshStandardMaterial({ color: 0x8a6a1c, roughness: 0.55, metalness: 0.3 })
    const lamp = new THREE.MeshBasicMaterial({ color: AMBER.clone(), toneMapped: false })
    const rock = caveRockMaterial()
    const geo = {
      wall: wallGeometry(),
      band: new THREE.CylinderGeometry(SHAFT_R - 0.1, SHAFT_R - 0.1, 0.55, 56, 1, true),
      ring: new THREE.TorusGeometry(SHAFT_R - 0.42, 0.06, 6, 72),
      rail: new THREE.BoxGeometry(0.28, SEG, 0.4),
      deck: new THREE.CylinderGeometry(PLATFORM_R, PLATFORM_R * 0.96, 0.32, 64),
      grate: new THREE.CylinderGeometry(PLATFORM_R * 0.78, PLATFORM_R * 0.78, 0.03, 64),
      edge: new THREE.TorusGeometry(PLATFORM_R - 0.18, 0.05, 6, 96),
      arm: new THREE.BoxGeometry(SHAFT_R - PLATFORM_R + 0.2, 0.36, 0.7),
      stripe: new THREE.TorusGeometry(PLATFORM_R - 0.02, 0.09, 4, 96),
      post: new THREE.BoxGeometry(0.3, 3.2, 0.4),
      bulb: new THREE.BoxGeometry(0.22, 0.22, 0.22),
    }
    return { mats: { steel, dark, hazard, lamp, rock }, geo }
  }, [])
  useEffect(
    () => () => {
      for (const g of Object.values(kit.geo)) g.dispose()
      for (const m of Object.values(kit.mats)) m.dispose()
    },
    [kit],
  )
  return kit
}

type Kit = ReturnType<typeof useKit>

/** One segment's fittings: the steel band over its seam, the lamp ring, the two rails. */
function Fittings({ kit, rock }: { kit: Kit; rock: boolean }) {
  const { geo, mats } = kit
  return (
    <>
      {rock && <mesh geometry={geo.wall} material={mats.rock} />}
      <mesh geometry={geo.band} material={mats.dark} />
      <mesh geometry={geo.ring} material={mats.lamp} rotation-x={Math.PI / 2} position-y={0.05} />
      {[1, -1].map((s) => (
        <mesh key={s} geometry={geo.rail} material={mats.steel} position={[s * (SHAFT_R - 0.32), SEG / 2, 0]} />
      ))}
    </>
  )
}

export function LiftShaft() {
  const kit = useKit()
  const platform = useRef<THREE.Group>(null)
  const carriage = useRef<THREE.Group>(null)
  const body = useRef<RapierRigidBody>(null)
  const mouthShaft = useRef<THREE.Group>(null)
  const segs = useRef<(THREE.Group | null)[]>([])
  const caveShaft = useRef<THREE.Group>(null)
  const posts = useRef<THREE.Group>(null)
  const phase = useCave((s) => s.phase)
  useCave((s) => s.layout) // (re-drawn once the caves' layout is in: their shaft's fittings)
  const gate = useCave((s) => s.gate)
  const m = useMemo(() => liftMouth(gate), [gate])

  useFrame(({ clock }) => {
    updateLift()
    const t = clock.elapsedTime
    const k = lift.moving ? 0.85 + 0.15 * Math.sin(t * 14) : 0.7 + 0.3 * Math.sin(t * 2)
    kit.mats.lamp.color.setRGB(AMBER.r * k, AMBER.g * k, AMBER.b * k)
    if (platform.current) {
      platform.current.position.copy(lift.pos)
      platform.current.quaternion.copy(lift.q)
    }
    if (carriage.current) {
      carriage.current.position.copy(lift.pos)
      carriage.current.quaternion.copy(lift.carriageQ)
    }
    const b = body.current
    if (b) {
      b.setNextKinematicTranslation(lift.pos)
      b.setNextKinematicRotation(lift.q)
    }
    // the shaft under the mouth: only while the platform is down it
    const g = mouthShaft.current
    if (g) {
      g.visible = lift.where === 'mouth' && lift.depth > 0.02
      g.rotation.y = lift.railMouth
      const off = ((lift.scroll % SEG) + SEG) % SEG
      for (let i = 0; i < N_SEG; i++) {
        const s = segs.current[i]
        if (s) s.position.y = m.floorY - SEG * (i + 1) + off
      }
    }
    if (posts.current) {
      posts.current.rotation.y = lift.railMouth
      posts.current.visible = lift.where === 'mouth' && gate === 'mouth'
    }
    if (caveShaft.current) {
      caveShaft.current.visible = phase !== 'surface' && !!lift.lay
      caveShaft.current.rotation.y = lift.railCave
    }
  })

  const lay = lift.lay
  return (
    <>
      {/* the platform */}
      <group ref={platform}>
        <mesh geometry={kit.geo.deck} material={kit.mats.steel} position-y={-0.16} />
        <mesh geometry={kit.geo.grate} material={kit.mats.dark} position-y={0.005} />
        <mesh geometry={kit.geo.stripe} material={kit.mats.hazard} rotation-x={Math.PI / 2} position-y={-0.06} />
        <mesh geometry={kit.geo.edge} material={kit.mats.lamp} rotation-x={Math.PI / 2} position-y={0.02} />
      </group>
      {/* the carriage under the deck: its arms in the rails */}
      <group ref={carriage}>
        {[1, -1].map((s) => (
          <mesh key={s} geometry={kit.geo.arm} material={kit.mats.dark} position={[s * (PLATFORM_R + (SHAFT_R - PLATFORM_R) / 2 - 0.1), -0.2, 0]} />
        ))}
      </group>
      <RigidBody ref={body} type="kinematicPosition" colliders={false}>
        <CuboidCollider args={[PLATFORM_R * 0.85, 0.14, PLATFORM_R * 0.85]} position={[0, -0.14, 0]} />
      </RigidBody>
      {/* under the mouth: the posts the rails come up to, and the looping shaft */}
      <group position={m.origin} quaternion={m.q}>
        <group ref={posts} position={[0, 0, m.padZ]}>
          {[1, -1].map((s) => (
            <group key={s} position={[s * 3.45, m.floorY + 1.6, 0]}>
              <mesh geometry={kit.geo.post} material={kit.mats.steel} />
              <mesh geometry={kit.geo.bulb} material={kit.mats.lamp} position={[-s * 0.2, 1.45, 0]} />
            </group>
          ))}
        </group>
        <group ref={mouthShaft} visible={false} position={[0, 0, m.padZ]}>
          {Array.from({ length: N_SEG }, (_, i) => (
            <group key={i} ref={(el) => void (segs.current[i] = el)}>
              <Fittings kit={kit} rock />
            </group>
          ))}
        </group>
      </group>
      {/* the caves' shaft: its lamps and rails (its rock is the caves' own) */}
      {lay && (
        <group ref={caveShaft} position={[lay.U0[0] + cavePad(lay, gate).x, lay.U0[1] + cavePad(lay, gate).y, lay.U0[2] + cavePad(lay, gate).z]} visible={false}>
          {Array.from({ length: 8 }, (_, i) => (
            <group key={i} position-y={(i + 1) * SEG - 0.3}>
              <Fittings kit={kit} rock={false} />
            </group>
          ))}
        </group>
      )}
    </>
  )
}
