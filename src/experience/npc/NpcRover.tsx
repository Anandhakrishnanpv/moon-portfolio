import { useEffect, useMemo, useRef } from 'react'
import { useGLTF } from '@react-three/drei'
import { useFrame } from '@react-three/fiber'
import { CuboidCollider, RigidBody, type RapierRigidBody } from '@react-three/rapier'
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { finishOf, makeFinishes, MAST_HEAD, MAST_PIVOT, NPC_SCALE, partNumber, WHEELS, type Finish } from './npcRoverParts'
import { npc, setSiteOffsets, stepNpc } from '../../systems/npc/npcDriver'
import { view } from '../../systems/interaction/view'
import { STATIONS } from '../../content/stations'
import { SITES } from '../stations/Sites'
import { CENTRE, groundHeight, PLANET_R } from '../world/planet'
import { shadowWake } from '../world/Lighting'

/**
 * The NPC rover (systems/npc/npcDriver.ts drives it): a Perseverance-class science rover going about its
 * survey. Drawn from public/models/npc/perseverance.glb with the real rover's finishes (npcRoverParts.ts),
 * its parts merged per finish (a handful of draw calls); the six wheels roll with its speed, the body
 * pitches and rolls with the ground under its wheels, the mast head pans as it looks around, and at
 * each site the SuperCam laser fires at a rock (a red beam from the mast and a flickering spot). Solid:
 * a kinematic body the player's rover bumps against.
 */
const URL = '/models/npc/perseverance.glb'
const SHADOW_URL = '/models/npc/perseverance-shadow.glb' // (a coarse copy that only casts its shadow)
setSiteOffsets((i) => SITES[STATIONS[i].id]?.at)

const basis = new THREE.Matrix4()
const right = new THREE.Vector3()
const q = new THREE.Quaternion()
const tilt = new THREE.Quaternion()
const e = new THREE.Euler()
const v = new THREE.Vector3()
const v2 = new THREE.Vector3()

export function NpcRover() {
  const { scene } = useGLTF(URL)
  const { scene: shadowScene } = useGLTF(SHADOW_URL)
  const root = useRef<THREE.Group>(null)
  const body = useRef<RapierRigidBody>(null)
  const mast = useRef<THREE.Group>(null)
  const wheels = useRef<(THREE.Mesh | null)[]>([])
  const laser = useRef<THREE.Mesh>(null)
  const spot = useRef<THREE.Mesh>(null)
  const smooth = useRef({ pitch: 0, roll: 0, h: 0 })

  // Parts → merged meshes per finish; wheels each on their axle; the mast head on its pivot.
  const built = useMemo(() => {
    const mats = makeFinishes()
    const bodyGeo = new Map<Finish, THREE.BufferGeometry[]>()
    const mastGeo = new Map<Finish, THREE.BufferGeometry[]>()
    const wheelParts: { geo: THREE.BufferGeometry; centre: THREE.Vector3 }[] = []
    scene.updateMatrixWorld(true)
    scene.traverse((o) => {
      const m = o as THREE.Mesh
      if (!m.isMesh) return
      const n = partNumber(m.name || m.parent?.name || '')
      const g = m.geometry.clone().applyMatrix4(m.matrixWorld)
      for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal') g.deleteAttribute(k)
      if (WHEELS.includes(n)) {
        g.computeBoundingBox()
        const b = g.boundingBox!
        const r = (b.max.z - b.min.z) / 2
        const centre = new THREE.Vector3((b.min.x + b.max.x) / 2, b.min.y + r, (b.min.z + b.max.z) / 2)
        g.translate(-centre.x, -centre.y, -centre.z)
        wheelParts[WHEELS.indexOf(n)] = { geo: g, centre }
        return
      }
      const f = finishOf(n)
      const into = MAST_HEAD.includes(n) ? mastGeo : bodyGeo
      if (into === mastGeo) g.translate(-MAST_PIVOT[0], 0, -MAST_PIVOT[1])
      const list = into.get(f) ?? []
      list.push(g)
      into.set(f, list)
    })
    const merge = (m: Map<Finish, THREE.BufferGeometry[]>) =>
      [...m].map(([f, list]) => {
        const g = mergeGeometries(list)!
        list.forEach((x) => x.dispose())
        return { f, g }
      })
    // The shadow caster: the coarse copy merged into one mesh, drawn only into the shadow map (it doesn't
    // turn its wheels or mast — no one can tell in a shadow), so a moving NPC redrawing the shadow map
    // costs a fifth of what its full model would.
    const sg: THREE.BufferGeometry[] = []
    shadowScene.updateMatrixWorld(true)
    shadowScene.traverse((o) => {
      const m = o as THREE.Mesh
      if (!m.isMesh) return
      const g = m.geometry.clone().applyMatrix4(m.matrixWorld)
      for (const k of Object.keys(g.attributes)) if (k !== 'position') g.deleteAttribute(k)
      sg.push(g)
    })
    const shadowGeo = mergeGeometries(sg)!
    sg.forEach((g) => g.dispose())
    const shadowMat = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false })
    return { mats, body: merge(bodyGeo), mast: merge(mastGeo), wheels: wheelParts, shadowGeo, shadowMat }
  }, [scene, shadowScene])
  useEffect(
    () => () => {
      for (const p of [...built.body, ...built.mast]) p.g.dispose()
      for (const w of built.wheels) w?.geo.dispose()
      for (const m of Object.values(built.mats)) m.dispose()
      built.shadowGeo.dispose()
      built.shadowMat.dispose()
    },
    [built],
  )

  useFrame((state, rawDt) => {
    const dt = Math.min(rawDt, 0.1)
    stepNpc(dt, view.ready ? view.pos : null)
    const g = root.current
    if (!g) return
    // Body attitude: the ground under its wheels (±1.3 m fore and aft, ±1.2 m either side), smoothed.
    right.crossVectors(npc.up, npc.fwd).normalize() // (the model's +x)
    const hAt = (fwd: number, side: number) => groundHeight(v.copy(npc.pos).addScaledVector(npc.fwd, fwd).addScaledVector(right, side), 0.6)
    const hF = hAt(1.3, 0),
      hB = hAt(-1.3, 0),
      hL = hAt(0, -1.2),
      hR = hAt(0, 1.2)
    const s = smooth.current
    const k = Math.min(1, dt * 6)
    s.pitch += (Math.atan2(hF - hB, 2.6) - s.pitch) * k
    s.roll += (Math.atan2(hR - hL, 2.4) - s.roll) * k
    s.h += ((hF + hB + hL + hR) / 4 - s.h) * (s.h === 0 ? 1 : k)
    basis.makeBasis(right, npc.up, npc.fwd)
    q.setFromRotationMatrix(basis)
    tilt.setFromEuler(e.set(-s.pitch, 0, s.roll))
    q.multiply(tilt)
    // On the ground: the datum sphere plus the mean height under its wheels.
    v.copy(npc.pos).sub(CENTRE).normalize()
    g.position.copy(CENTRE).addScaledVector(v, PLANET_R + s.h + 0.02)
    g.quaternion.copy(q)
    // Wheels roll; the mast pans.
    for (const w of wheels.current) if (w) w.rotation.x = npc.wheel
    if (mast.current) mast.current.rotation.y = npc.mastYaw
    // The SuperCam laser: from the mast head to the rock.
    if (laser.current && spot.current) {
      // (shrunk away when off, never hidden: hidden objects aren't precompiled behind the loader)
      const on = npc.laser > 0.02
      if (!on) {
        laser.current.scale.setScalar(1e-6)
        spot.current.scale.setScalar(1e-6)
      } else {
        v.set(MAST_PIVOT[0], 0.43, MAST_PIVOT[1] + 0.03).multiplyScalar(NPC_SCALE)
        g.localToWorld(v)
        v2.copy(npc.laserAt)
        const len = v.distanceTo(v2)
        laser.current.position.copy(v).lerp(v2, 0.5)
        laser.current.lookAt(v2)
        laser.current.scale.set(1, 1, len)
        ;(laser.current.material as THREE.MeshBasicMaterial).opacity = 0.55 * npc.laser
        spot.current.position.copy(v2).addScaledVector(npc.up, 0.03)
        spot.current.scale.setScalar(0.6 + 0.8 * npc.laser)
        ;(spot.current.material as THREE.MeshBasicMaterial).opacity = npc.laser
      }
    }
    // Its collider follows it.
    body.current?.setNextKinematicTranslation(v.copy(g.position).addScaledVector(npc.up, 0.75))
    body.current?.setNextKinematicRotation(q)
    // Its shadow: redraw the shadow map while it moves near the camera.
    if (Math.abs(npc.speed) > 0.02 && state.camera.position.distanceToSquared(g.position) < 60 * 60) shadowWake.frames = 1
  })

  return (
    <>
      <group ref={root}>
        <group scale={NPC_SCALE}>
          {built.body.map(({ f, g }) => (
            <mesh key={f} geometry={g} material={built.mats[f]} receiveShadow />
          ))}
          <mesh geometry={built.shadowGeo} material={built.shadowMat} castShadow />
          <group ref={mast} position={[MAST_PIVOT[0], 0, MAST_PIVOT[1]]}>
            {built.mast.map(({ f, g }) => (
              <mesh key={f} geometry={g} material={built.mats[f]} receiveShadow />
            ))}
          </group>
          {built.wheels.map((w, i) =>
            w ? (
              <mesh
                key={i}
                ref={(m) => void (wheels.current[i] = m)}
                geometry={w.geo}
                material={built.mats.wheel}
                position={w.centre}
                receiveShadow
              />
            ) : null,
          )}
        </group>
      </group>
      {/* The SuperCam laser: a hairline beam and a spot where it strikes. */}
      <mesh ref={laser} scale={1e-6} renderOrder={6} frustumCulled={false}>
        <boxGeometry args={[0.012, 0.012, 1]} />
        <meshBasicMaterial color={new THREE.Color(4, 0.35, 0.2)} transparent opacity={0} blending={THREE.AdditiveBlending} depthWrite={false} toneMapped={false} />
      </mesh>
      <mesh ref={spot} scale={1e-6} renderOrder={6} frustumCulled={false}>
        <sphereGeometry args={[0.08, 12, 8]} />
        <meshBasicMaterial color={new THREE.Color(6, 0.5, 0.25)} transparent opacity={0} blending={THREE.AdditiveBlending} depthWrite={false} toneMapped={false} />
      </mesh>
      <RigidBody ref={body} type="kinematicPosition" colliders={false}>
        <CuboidCollider args={[1.3, 0.65, 1.45]} />
      </RigidBody>
    </>
  )
}

useGLTF.preload(URL)
useGLTF.preload(SHADOW_URL)
