import { useEffect, useMemo } from 'react'
import { useFrame } from '@react-three/fiber'
import { useRapier } from '@react-three/rapier'
import type RAPIER from '@dimforge/rapier3d-compat'
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { caveRockMaterial } from '../cave/caveMaterial'
import { BAKE_SCALE, COLLAR_R, SHAFT_R } from '../cave/consts'
import { dayNight } from '../world/daynight'
import { lift } from '../cave/lift'
import { CRACK_H, crackFrame, DAIS_R, groundY, RAMP_FOOT_Z, RAMP_TOP_Z, RAMP_W, STAIR } from './crackPlace'

/**
 * The Crack, drawn and solid (crackPlace.ts): the dais of black rock with the bore in its middle, the crown of
 * broken slabs round its rim (open to the south, where the causeway arrives), the causeway, and the monoliths
 * lining it. One mesh in the caves' rock material (its light baked in: a red glow welling up out of the bore,
 * stronger at night), one trimesh collider. The bore's own walls and the platform are the lift's
 * (cave/LiftShaft.tsx, drawn when the lift is at the Crack).
 */
const h3 = (x: number, y: number, z: number) => {
  let h = Math.imul(Math.floor(x * 7.3) | 0, 374761393) ^ Math.imul(Math.floor(y * 7.3) | 0, 668265263) ^ Math.imul(Math.floor(z * 7.3) | 0, 1274126177)
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296
}
const rough = (g: THREE.BufferGeometry, amt: number, keep?: (x: number, y: number, z: number) => boolean) => {
  const p = g.attributes.position as THREE.BufferAttribute
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i),
      y = p.getY(i),
      z = p.getZ(i)
    if (keep?.(x, y, z)) continue
    p.setXYZ(i, x + (h3(x, y, z) - 0.5) * amt, y + (h3(z, x, y) - 0.5) * amt * 0.6, z + (h3(y, z, x) - 0.5) * amt)
  }
  return g
}

function buildGate() {
  const parts: THREE.BufferGeometry[] = []
  // the dais: a rough drum, its top an annulus round the bore (flat: it's driven on), sunk into the ground
  const drum = new THREE.CylinderGeometry(DAIS_R, DAIS_R + 1.6, CRACK_H + 6, 40, 6, true).translate(0, (CRACK_H - 6) / 2, 0)
  rough(drum, 0.9, (_x, y) => y > CRACK_H - 0.3)
  parts.push(drum)
  const top = new THREE.RingGeometry(COLLAR_R - 0.05, DAIS_R, 40, 2).rotateX(-Math.PI / 2).translate(0, CRACK_H, 0)
  parts.push(top)
  // the bore's lip, under the lift's steel collar (cave/liftDeck.ts) and behind its shaft's walls
  const lip = new THREE.CylinderGeometry(COLLAR_R - 0.05, COLLAR_R - 0.05, 3, 40, 1, true).translate(0, CRACK_H - 1.5, 0)
  const li = lip.index!
  for (let i = 0; i < li.count; i += 3) {
    const t = li.getX(i + 1)
    li.setX(i + 1, li.getX(i + 2))
    li.setX(i + 2, t)
  }
  parts.push(lip)
  // the crown: broken slabs round the rim, leaning out, a gap to the south for the causeway
  for (let i = 0; i < 11; i++) {
    const a = -Math.PI / 2 + (i / 11) * Math.PI * 2 + 0.3
    const fromSouth = Math.abs(Math.atan2(Math.sin(a - Math.PI / 2), Math.cos(a - Math.PI / 2)))
    if (fromSouth < 0.42) continue
    const h = 3.5 + h3(i, 1, 2) * 6
    const slab = new THREE.BoxGeometry(2.6 + h3(i, 2, 3) * 1.5, h, 1.2, 2, 4, 1).translate(0, h / 2, 0)
    // a broken top: the upper corners cut at a slant
    const p = slab.attributes.position as THREE.BufferAttribute
    const cut = (h3(i, 5, 5) - 0.5) * 2.4
    for (let k = 0; k < p.count; k++) if (p.getY(k) > h - 0.01) p.setY(k, h + p.getX(k) * cut * 0.5)
    rough(slab, 0.35)
    slab.rotateX(-0.12 - h3(i, 3, 4) * 0.1)
    slab.rotateY(-a + Math.PI / 2)
    slab.translate(Math.cos(a) * (DAIS_R - 1.1), CRACK_H - 0.4, Math.sin(a) * (DAIS_R - 1.1))
    parts.push(slab)
  }
  // the minis' stair-house (crackPlace STAIR): two side walls, a back wall and a roof of rough stone over the steps
  // down; its door toward the bore (the dark inside it: a mesh of its own, below)
  {
    const zc = (STAIR.door + STAIR.back) / 2,
      len = STAIR.door - STAIR.back
    const H = 2.5
    for (const side of [-1, 1]) parts.push(rough(new THREE.BoxGeometry(0.55, H, len + 0.3, 1, 3, 3), 0.18).translate(side * (STAIR.x + 0.1), CRACK_H + H / 2 - 0.05, zc))
    parts.push(rough(new THREE.BoxGeometry(STAIR.x * 2 + 0.7, H, 0.5, 3, 3, 1), 0.18).translate(0, CRACK_H + H / 2 - 0.05, STAIR.back - 0.2))
    parts.push(rough(new THREE.BoxGeometry(STAIR.x * 2 + 1.3, 0.45, len + 1.1, 3, 1, 3), 0.22).rotateX(0.06).translate(0, CRACK_H + H + 0.15, zc + 0.15))
    // a lintel stone over the door, a step of a sill
    parts.push(rough(new THREE.BoxGeometry(STAIR.x * 2 + 0.9, 0.5, 0.6, 3, 1, 1), 0.15).translate(0, CRACK_H + H - 0.2, STAIR.door + 0.1))
  }
  // the causeway: a ramp from the ground to the dais's top, its sides down into the ground
  {
    const z0 = RAMP_TOP_Z,
      z1 = RAMP_FOOT_Z,
      w = RAMP_W
    const yTop = CRACK_H,
      yFoot = groundY(0, z1) - 0.25,
      base = Math.min(-4, yFoot - 3)
    // (two quads on top across the width, then the sides: a hand-built prism)
    const P = [
      [-w, yTop, z0],
      [w, yTop, z0],
      [-w, yFoot, z1],
      [w, yFoot, z1],
      [-w - 0.6, base, z0],
      [w + 0.6, base, z0],
      [-w - 0.6, base, z1 + 1],
      [w + 0.6, base, z1 + 1],
    ]
    const tri = [
      [0, 2, 1],
      [1, 2, 3], // top
      [0, 4, 2],
      [2, 4, 6], // west side
      [1, 3, 5],
      [3, 7, 5], // east side
      [2, 6, 3],
      [3, 6, 7], // foot
    ]
    const g = new THREE.BufferGeometry()
    const pos: number[] = []
    for (const t of tri) for (const k of t) pos.push(...P[k])
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
    g.setAttribute('uv', new THREE.Float32BufferAttribute(new Array((pos.length / 3) * 2).fill(0), 2))
    g.computeVertexNormals()
    g.setIndex([...Array(pos.length / 3).keys()])
    parts.push(g)
  }
  // the monoliths: six pairs along the causeway's foot half, on the ground
  for (let i = 0; i < 6; i++)
    for (const side of [-1, 1]) {
      const h = 4.5 + h3(i, side, 9) * 3
      const m = new THREE.BoxGeometry(1.1, h, 0.7, 1, 3, 1).translate(0, h / 2 - 1.2, 0)
      rough(m, 0.25)
      m.rotateZ(side * 0.05)
      m.translate(side * (RAMP_W + 2.6), groundY(side * (RAMP_W + 2.6), RAMP_TOP_Z + 14 + i * 7.5), RAMP_TOP_Z + 14 + i * 7.5)
      parts.push(m)
    }
  const all = parts.map((g) => {
    const n = g.index ? g.toNonIndexed() : g
    n.deleteAttribute('uv')
    n.computeVertexNormals()
    return n
  })
  const geo = mergeGeometries(all, false)!
  // baked light: a faint cold ambient, and red welling out of the bore (the glow column and the lamps, drawn
  // apart, brighten at night)
  const p = geo.attributes.position as THREE.BufferAttribute
  const bake = new Uint16Array(p.count * 3)
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i),
      y = p.getY(i),
      z = p.getZ(i)
    const d = Math.hypot(x, y - CRACK_H - 1, z)
    const red = Math.max(0, 1 - d / 9) ** 3 * 0.9
    bake[i * 3] = Math.min(65535, ((0.008 + red) / BAKE_SCALE) * 65535)
    bake[i * 3 + 1] = Math.min(65535, ((0.008 + red * 0.1) / BAKE_SCALE) * 65535)
    bake[i * 3 + 2] = Math.min(65535, ((0.011 + red * 0.05) / BAKE_SCALE) * 65535)
  }
  geo.setAttribute('bake', new THREE.BufferAttribute(bake, 3, true))
  geo.computeBoundingSphere()
  for (const g of parts) g.dispose()
  return geo
}

export function CrackGate() {
  const { world, rapier } = useRapier()
  const { origin, q } = useMemo(() => crackFrame(), [])
  const parts = useMemo(() => {
    const geo = buildGate()
    const mat = caveRockMaterial()
    const rock = new THREE.Mesh(geo, mat)
    rock.castShadow = true
    rock.receiveShadow = true
    rock.userData.noCollide = true
    // the glow up out of the bore: a soft red column, brighter at night
    const glowMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      uniforms: { uK: { value: 0.3 }, uT: { value: 0 } },
      vertexShader: 'varying vec2 vUv; varying float vD; void main(){ vUv = uv; vec4 mv = modelViewMatrix * vec4(position, 1.0); vD = -mv.z; gl_Position = projectionMatrix * mv; }',
      fragmentShader:
        'uniform float uK; uniform float uT; varying vec2 vUv; varying float vD; void main(){ float f = (1.0 - vUv.y) * (1.0 - vUv.y); float fl = 0.85 + 0.15 * sin(uT * 2.3 + vUv.x * 18.0); float near = smoothstep(4.0, 14.0, vD); gl_FragColor = vec4(vec3(0.55, 0.05, 0.02) * f * uK * fl * near, 1.0); }',
    })
    const glow = new THREE.Mesh(new THREE.CylinderGeometry(SHAFT_R - 0.2, SHAFT_R + 0.4, 9, 32, 1, true), glowMat)
    glow.position.set(0, CRACK_H + 4.5, 0)
    glow.renderOrder = 3
    // red lamps on the monoliths' faces
    const lampMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.5, 0.3, 0.12), toneMapped: false })
    const lampGeo = new THREE.SphereGeometry(0.14, 8, 6)
    const lamps = new THREE.InstancedMesh(lampGeo, lampMat, 12)
    const M = new THREE.Matrix4()
    let k = 0
    for (let i = 0; i < 6; i++) for (const side of [-1, 1]) lamps.setMatrixAt(k++, M.makeTranslation(side * (RAMP_W + 2.2), 3.2 + groundY(side * (RAMP_W + 2.2), RAMP_TOP_Z + 14 + i * 7.5), RAMP_TOP_Z + 14 + i * 7.5))
    lamps.computeBoundingSphere()
    // the stair's dark: the steps go down into it (the minis sink out of sight there: ritual.ts)
    const pitMat = new THREE.MeshBasicMaterial({ color: 0x000000, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })
    const pitGeo = new THREE.PlaneGeometry(STAIR.w * 2 + 0.2, STAIR.door - 0.6 - STAIR.back).rotateX(-Math.PI / 2)
    const pit = new THREE.Mesh(pitGeo, pitMat)
    pit.position.set(0, CRACK_H + 0.02, (STAIR.door - 0.6 + STAIR.back) / 2)
    pit.renderOrder = -1
    return { geo, mat, rock, glow, glowMat, lamps, lampMat, lampGeo, pit, pitMat, pitGeo }
  }, [])
  useEffect(() => {
    const w = world as unknown as RAPIER.World
    const R = rapier as typeof RAPIER
    const body = w.createRigidBody(R.RigidBodyDesc.fixed().setTranslation(origin.x, origin.y, origin.z).setRotation({ x: q.x, y: q.y, z: q.z, w: q.w }))
    const pos = parts.geo.attributes.position.array as Float32Array
    const idx = new Uint32Array(pos.length / 3).map((_, i) => i)
    w.createCollider(R.ColliderDesc.trimesh(pos, idx), body)
    return () => {
      if (w.getRigidBody(body.handle)) w.removeRigidBody(body)
    }
  }, [world, rapier, origin, q, parts])
  useEffect(
    () => () => {
      for (const d of [parts.geo, parts.mat, parts.glow.geometry, parts.glowMat, parts.lampMat, parts.lampGeo, parts.pitMat, parts.pitGeo]) d.dispose()
      parts.lamps.dispose()
    },
    [parts],
  )
  const bore = useMemo(() => new THREE.Vector3(0, CRACK_H, 0).applyQuaternion(q).add(origin), [origin, q])
  useFrame(({ clock, camera }) => {
    const night = dayNight.k
    // (gone as the platform sinks in it: the camera rides down inside the column)
    const sinking = lift.gate === 'crack' && lift.where === 'mouth' ? Math.max(0, 1 - lift.depth / 2.5) : 1
    // a beacon seen from afar; close to, on the dais, only a faint haze over the bore — at night with bloom it was a
    // wall of peach light over the rover, the minis and the walker (owner, 2026-12-14)
    const close = THREE.MathUtils.smoothstep(camera.position.distanceTo(bore), 12, 60)
    parts.glowMat.uniforms.uK.value = (0.2 + 0.6 * night) * sinking * (0.08 + 0.92 * close)
    parts.glowMat.uniforms.uT.value = clock.elapsedTime
    const pulse = 0.6 + 0.4 * Math.sin(clock.elapsedTime * 1.1)
    parts.lampMat.color.setRGB(2.5, 0.3, 0.12).multiplyScalar((0.15 + 0.85 * night) * pulse)
  })
  return (
    <group position={origin} quaternion={q}>
      <primitive object={parts.rock} />
      <primitive object={parts.glow} />
      <primitive object={parts.lamps} />
      <primitive object={parts.pit} />
    </group>
  )
}
