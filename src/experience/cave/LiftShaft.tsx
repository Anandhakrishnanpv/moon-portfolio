import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { CylinderCollider, RigidBody, TrimeshCollider, type RapierRigidBody } from '@react-three/rapier'
import * as THREE from 'three'
import { useCave } from '../../stores/cave'
import { caveRockMaterial } from './caveMaterial'
import { BAKE_SCALE, COLLAR_R, LAMP_GAP, SHAFT_R } from './consts'
import { pitUniforms } from '../terrain/terrainMaterial'
import { cavePad, DEPTH_A, lift, liftMouth, padDeck, PLATFORM_R, updateLift } from './lift'
import { collarGeometry, collarSolid, deckGeometry, deckTexture, rampGeometry } from './liftDeck'

/**
 * The lift (lift.ts), drawn: the platform with the rover's deck, its two arms riding the rails; the shaft under
 * the mouth — rock walls in 8 m rings, each seam hidden under a steel band and a ring of amber lamps, two rails
 * up its sides — looping past while the caves load; and the same lamps and rails up the caves' own shaft.
 * The platform is solid to its edge (a kinematic body following it), and a steel collar closes the ground to it at
 * every stop (liftDeck.ts): one flat floor from the ground onto the deck.
 */
const SEG = LAMP_GAP
const N_SEG = Math.ceil((DEPTH_A + 14) / SEG) + 1
const AMBER = new THREE.Color(1.6, 0.8, 0.25)
// (the lamps' light baked into the walls: the same light as the caves' shaft, layout.ts LAMP_COL / LAMP_RANGE)
const LAMP_COL = [0.9, 0.55, 0.2],
  LAMP_RED = [0.9, 0.18, 0.1], // (the Crack's: its shaft below is lit red)
  LAMP_RANGE = 8

/** One ring of shaft wall, SEG high, facing in: rock with relief that repeats exactly from one ring to the next. */
function wallGeometry(col: number[]) {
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
      r += col[0] * k
      gg += col[1] * k
      b += col[2] * k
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
    const steel = new THREE.MeshStandardMaterial({ color: 0x6a6f76, roughness: 0.5, metalness: 0.4, emissive: 0x6a6f76, emissiveIntensity: 0.05 })
    const plate = new THREE.MeshStandardMaterial({ color: 0x3f4349, roughness: 0.7, metalness: 0.25, emissive: 0x3f4349, emissiveIntensity: 0.06, side: THREE.DoubleSide })
    const dark = new THREE.MeshStandardMaterial({ color: 0x34383d, roughness: 0.6, metalness: 0.4, emissive: 0x34383d, emissiveIntensity: 0.06 })
    const lamp = new THREE.MeshBasicMaterial({ color: AMBER.clone(), toneMapped: false })
    const rock = caveRockMaterial()
    // (a trace of its own light, so the deck reads as a floor at night and in the caves, not as a black hole)
    const map = deckTexture()
    const floor = new THREE.MeshStandardMaterial({ map, roughness: 0.62, metalness: 0.25, emissive: 0xffffff, emissiveMap: map, emissiveIntensity: 0.06, side: THREE.DoubleSide })
    const geo = {
      wall: wallGeometry(LAMP_COL),
      wallRed: wallGeometry(LAMP_RED),
      band: new THREE.CylinderGeometry(SHAFT_R - 0.1, SHAFT_R - 0.1, 0.55, 56, 1, true),
      ring: new THREE.TorusGeometry(SHAFT_R - 0.42, 0.06, 6, 72),
      rail: new THREE.BoxGeometry(0.28, SEG, 0.4),
      deck: deckGeometry(),
      collar: collarGeometry(),
      ramp: rampGeometry(),
      edge: new THREE.RingGeometry(PLATFORM_R - 0.2, PLATFORM_R - 0.11, 96),
      arm: new THREE.BoxGeometry(SHAFT_R - PLATFORM_R + 0.2, 0.36, 0.7),
      post: new THREE.BoxGeometry(0.3, 3.2, 0.4),
      bulb: new THREE.BoxGeometry(0.22, 0.22, 0.22),
    }
    return { mats: { steel, dark, lamp, rock, floor, plate }, geo, map, solid: collarSolid() }
  }, [])
  useEffect(
    () => () => {
      for (const g of Object.values(kit.geo)) g.dispose()
      for (const m of Object.values(kit.mats)) m.dispose()
      kit.map.dispose()
    },
    [kit],
  )
  return kit
}

type Kit = ReturnType<typeof useKit>

/** One segment's fittings: the steel band over its seam, the lamp ring, the two rails. */
function Fittings({ kit, rock }: { kit: Kit; rock: 'wall' | 'wallRed' | null }) {
  const { geo, mats } = kit
  return (
    <>
      {rock && <mesh geometry={geo[rock]} material={mats.rock} />}
      <mesh geometry={geo.band} material={mats.dark} />
      <mesh geometry={geo.ring} material={mats.lamp} rotation-x={Math.PI / 2} position-y={0.05} />
      {[1, -1].map((s) => (
        <mesh key={s} geometry={geo.rail} material={mats.steel} position={[s * (SHAFT_R - 0.32), SEG / 2, 0]} />
      ))}
    </>
  )
}

const LEVEL = new THREE.Quaternion()
/** The steel collar round a stop, level with the deck standing there: drawn, and solid. */
function Collar({ kit, at, q }: { kit: Kit; at: THREE.Vector3; q: THREE.Quaternion }) {
  return (
    <RigidBody type="fixed" colliders={false} position={at} quaternion={q}>
      <mesh geometry={kit.geo.collar} material={kit.mats.floor} receiveShadow />
      <mesh geometry={kit.geo.ramp} material={kit.mats.plate} receiveShadow />
      <TrimeshCollider args={[kit.solid.pos, kit.solid.idx]} />
    </RigidBody>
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
  const mouthAt = useMemo(() => {
    const w = liftMouth('mouth')
    pitUniforms.uPitUp.value.set(0, 1, 0).applyQuaternion(w.q)
    return new THREE.Vector3(0, w.floorY, w.padZ).applyQuaternion(w.q).add(w.origin)
  }, [])

  useFrame(({ clock, camera }) => {
    updateLift()
    // the ground opened over the mouth's shaft (only from near by: far off the ground's coarse triangles are wide)
    const pit = pitUniforms.uPit.value
    pit.set(mouthAt.x, mouthAt.y, mouthAt.z, camera.position.distanceToSquared(mouthAt) < 60 * 60 ? COLLAR_R - 0.05 : 0)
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
    // (the posts stand to the sides, whatever way the ride has turned the rails: turned with them, one stood in the
    // way out)
    if (posts.current) posts.current.visible = gate === 'mouth'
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
        <mesh geometry={kit.geo.deck} material={kit.mats.floor} position-y={-0.16} />
        <mesh geometry={kit.geo.edge} material={kit.mats.lamp} rotation-x={-Math.PI / 2} position-y={0.012} />
      </group>
      {/* the carriage under the deck: its arms in the rails */}
      <group ref={carriage}>
        {[1, -1].map((s) => (
          <mesh key={s} geometry={kit.geo.arm} material={kit.mats.dark} position={[s * (PLATFORM_R + (SHAFT_R - PLATFORM_R) / 2 - 0.1), -0.2, 0]} />
        ))}
      </group>
      <RigidBody ref={body} type="kinematicPosition" colliders={false}>
        <CylinderCollider args={[0.16, PLATFORM_R]} position={[0, -0.16, 0]} />
      </RigidBody>
      {/* the collars: at the two ways down, and round the two pads below */}
      {(['mouth', 'crack'] as const).map((g) => {
        const w = liftMouth(g)
        const at = new THREE.Vector3(0, w.floorY, w.padZ).applyQuaternion(w.q).add(w.origin)
        return <Collar key={g} kit={kit} at={at} q={w.q} />
      })}
      {lay && (['mouth', 'crack'] as const).map((g) => <Collar key={'below-' + g} kit={kit} at={padDeck(lay, g, new THREE.Vector3())} q={LEVEL} />)}
      {/* under the mouth: the posts the rails come up to, and the looping shaft */}
      <group position={m.origin} quaternion={m.q}>
        <group ref={posts} position={[0, 0, m.padZ]}>
          {[1, -1].map((s) => (
            <group key={s} position={[s * 4.05, m.floorY + 1.6, 0]}>
              <mesh geometry={kit.geo.post} material={kit.mats.steel} />
              <mesh geometry={kit.geo.bulb} material={kit.mats.lamp} position={[-s * 0.2, 1.45, 0]} />
            </group>
          ))}
        </group>
        <group ref={mouthShaft} visible={false} position={[0, 0, m.padZ]}>
          {Array.from({ length: N_SEG }, (_, i) => (
            <group key={i} ref={(el) => void (segs.current[i] = el)}>
              <Fittings kit={kit} rock={gate === 'crack' ? 'wallRed' : 'wall'} />
            </group>
          ))}
        </group>
      </group>
      {/* the caves' shaft: its lamps and rails (its rock is the caves' own) */}
      {lay && (
        <group ref={caveShaft} position={[lay.U0[0] + cavePad(lay, gate).x, lay.U0[1] + cavePad(lay, gate).y, lay.U0[2] + cavePad(lay, gate).z]} visible={false}>
          {Array.from({ length: 8 }, (_, i) => (
            <group key={i} position-y={(i + 1) * SEG - 0.3}>
              <Fittings kit={kit} rock={null} />
            </group>
          ))}
        </group>
      )}
    </>
  )
}
