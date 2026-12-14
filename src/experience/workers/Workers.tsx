import { useEffect, useMemo } from 'react'
import { GPU } from '../../app/gpu'
import { useFrame, useThree } from '@react-three/fiber'
import { useGLTF } from '@react-three/drei'
import * as THREE from 'three'
import { STATIONS } from '../../content/stations'
import { SITES } from '../stations/Sites'
import { ROCKET_SPOT } from '../rocket/Rocket'
import { chartPoint } from '../world/planet'
import { skyFrame } from '../world/skyFrame'
import { dayNight } from '../world/daynight'
import { view } from '../../systems/interaction/view'
import { useOnFoot } from '../../systems/player/onFoot'
import { TWIN_NPCS } from '../../systems/npc/twins'
import { createFleet, fleet, fleetSummary, stepFleet, type FleetWorld } from '../../systems/workers/fleet'
import { initLayout, layoutReady, YARDS } from '../../systems/workers/layout'
import { network, startNetwork } from '../../systems/workers/network'
import { buildWorker, LIGHT, TEAM, time, workerMaterial } from './workerLook'
import { WorkerLanes } from './WorkerLanes'
import { asset } from '../../utils/asset'

/**
 * The worker rovers (systems/workers/fleet.ts): 80 small one-wheeled inspection bots, ten to a station, at
 * work in the stations' yards and out on the lanes between them (their worn tracks: WorkerLanes.tsx).
 *
 * The model is "ByteBuddy - The Rover Bot" by Grimatrix (sketchfab.com/thakur.akash1915), Sketchfab Standard
 * licence (credit in docs/ASSETS.md), supplied by the owner and built for the web by scripts/model-build.mjs
 * (public/models/worker/worker.glb, 8.3k triangles; worker-far.glb, 2.7k, for far off); its textures are left
 * out for a finish of our own (workerLook.ts). It has no animation of its own: the motion is made here and in
 * the fleet — the wheel rolls, the body leans as it speeds up and rocks back as it stops (it balances on its
 * one wheel), banks into turns, the head turns to what it looks at and sweeps while scanning, a fan of light
 * from its eyes across what it inspects, its eyes in its light's colour.
 *
 * Drawn instanced, one material for all: within NEAR_DRAW m of the camera (the nearest MAX_NEAR) as three
 * instanced meshes (body, head, wheel), further out to FAR_DRAW m as one coarse copy; off screen, not at all.
 * Their shadows are their own (one instanced draw): a soft one on the ground from the wheel away from the Sun,
 * as long as the low Sun casts it, faded at night. (The shadow map is redrawn only when the player moves or
 * something wakes it — world/Lighting.tsx: ten bots always on the move in a yard would have kept it redrawing
 * every frame, or left their shadows behind them.) Loaded after landing (Later).
 */
const URL = asset('models/worker/worker.glb')
const FAR_URL = asset('models/worker/worker-far.glb')
const SCALE = 1.15 // (the model is ~1.42 m tall: ~1.63 m)
// (the full model further out on a dedicated card: owner, 2026-12-14, "a good draw distance")
const NEAR_DRAW = GPU.dedicated ? 120 : 75 // m
const FAR_DRAW = 450
const MAX_NEAR = GPU.dedicated ? 48 : 32
const MAX_SCAN = 16
const SHADOW_DRAW = 140 // m
const SUN_TAN_MIN = Math.tan(THREE.MathUtils.degToRad(8))
export const WORKER_HEIGHT = 1.63

// The yards, the fleet and the lanes: laid out once the module loads.
function setup() {
  if (layoutReady()) return
  const rocket = chartPoint(ROCKET_SPOT.x, ROCKET_SPOT.z)
  initLayout((i) => SITES[STATIONS[i].id]?.at, [{ p: rocket, r: 9 }])
  createFleet()
  startNetwork()
}

export function instanced(geo: THREE.BufferGeometry, mat: THREE.Material, n: number, team: THREE.InstancedBufferAttribute, light: THREE.InstancedBufferAttribute, shadow: boolean) {
  const g = geo.clone()
  g.setAttribute('aTeam', team)
  g.setAttribute('aLight', light)
  const m = new THREE.InstancedMesh(g, mat, n)
  m.count = 0
  m.castShadow = shadow
  m.receiveShadow = true
  m.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
  return m
}

/** The ground shadow: a quad from the wheel (y 0) to the shadow's tip (y 1), across x ±0.5; darkened by a multiply. */
export function shadowMaterial() {
  return new THREE.ShaderMaterial({
    vertexShader: /* glsl */ `
#include <common>
#include <logdepthbuf_pars_vertex>
varying vec2 vUv;
varying float vK;
void main() {
  vUv = vec2(position.x * 2.0, position.z);
  vK = instanceColor.r;
  gl_Position = projectionMatrix * viewMatrix * modelMatrix * instanceMatrix * vec4(position, 1.0);
  #include <logdepthbuf_vertex>
}`,
    fragmentShader: /* glsl */ `
#include <common>
#include <logdepthbuf_pars_fragment>
varying vec2 vUv;
varying float vK;
void main() {
  #include <logdepthbuf_fragment>
  // the bot's outline seen from the Sun, roughly: the wheel, then the narrower neck, the head near the tip
  float y = vUv.y;
  float w = mix(0.78, 1.0, smoothstep(0.62, 0.72, y)) * mix(1.0, 0.55, smoothstep(0.38, 0.5, y) * (1.0 - smoothstep(0.6, 0.66, y)));
  float across = 1.0 - smoothstep(0.55 * w, 1.0 * w, abs(vUv.x));
  float along = smoothstep(0.0, 0.04, y) * (1.0 - smoothstep(0.86, 1.0, y));
  float shade = across * along * mix(0.62, 0.42, y) + (1.0 - smoothstep(0.0, 0.1, y)) * (1.0 - smoothstep(0.3, 0.8, abs(vUv.x))) * 0.2;
  gl_FragColor = vec4(vec3(1.0 - clamp(shade, 0.0, 0.8) * vK), 1.0);
}`,
    transparent: true,
    depthWrite: false,
    blending: THREE.CustomBlending,
    blendEquation: THREE.AddEquation,
    blendSrc: THREE.ZeroFactor,
    blendDst: THREE.SrcColorFactor,
    polygonOffset: true,
    polygonOffsetFactor: -3,
    polygonOffsetUnits: -3,
  })
}

/** The scan fan: a faint flat wedge of light from the eyes, a bright line along its far edge (where it meets what's scanned). */
function fanGeometry() {
  const seg = 14,
    half = 0.42
  const pos: number[] = [],
    col: number[] = []
  for (let i = 0; i < seg; i++) {
    const a0 = -half + (2 * half * i) / seg,
      a1 = -half + (2 * half * (i + 1)) / seg
    pos.push(0, 0, 0, Math.sin(a0), 0, Math.cos(a0), Math.sin(a1), 0, Math.cos(a1))
    col.push(0, 0, 0, 0.12, 0.12, 0.12, 0.12, 0.12, 0.12) // (the wedge itself barely there)
  }
  // (the far edge: a bright thin line)
  for (let i = 0; i < seg; i++) {
    const a0 = -half + (2 * half * i) / seg,
      a1 = -half + (2 * half * (i + 1)) / seg
    const r0 = 0.97
    pos.push(Math.sin(a0) * r0, 0, Math.cos(a0) * r0, Math.sin(a0), 0, Math.cos(a0), Math.sin(a1), 0, Math.cos(a1))
    pos.push(Math.sin(a0) * r0, 0, Math.cos(a0) * r0, Math.sin(a1), 0, Math.cos(a1), Math.sin(a1) * r0, 0, Math.cos(a1) * r0)
    for (let k = 0; k < 6; k++) col.push(1, 1, 1)
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3))
  g.computeBoundingSphere()
  return g
}

function Fleet() {
  const gltf = useGLTF(URL)
  const far = useGLTF(FAR_URL)
  const { camera } = useThree()
  const rig = useMemo(() => {
    const near = buildWorker(gltf.scene)
    const farGeo = buildWorker(far.scene, { far: true }).body
    const mat = workerMaterial()
    const team = new THREE.InstancedBufferAttribute(new Float32Array(MAX_NEAR * 4), 4).setUsage(THREE.DynamicDrawUsage)
    const light = new THREE.InstancedBufferAttribute(new Float32Array(MAX_NEAR * 4), 4).setUsage(THREE.DynamicDrawUsage)
    const fTeam = new THREE.InstancedBufferAttribute(new Float32Array(fleet.length * 4), 4).setUsage(THREE.DynamicDrawUsage)
    const fLight = new THREE.InstancedBufferAttribute(new Float32Array(fleet.length * 4), 4).setUsage(THREE.DynamicDrawUsage)
    const body = instanced(near.body, mat, MAX_NEAR, team, light, false)
    const head = instanced(near.head, mat, MAX_NEAR, team, light, false)
    const wheel = instanced(near.wheel, mat, MAX_NEAR, team, light, false)
    const shadowGeo = new THREE.PlaneGeometry(1, 1, 1, 6).rotateX(-Math.PI / 2).translate(0, 0, 0.5)
    const shade = new THREE.InstancedMesh(shadowGeo, shadowMaterial(), fleet.length)
    shade.count = 0
    shade.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
    shade.setColorAt(0, new THREE.Color())
    shade.renderOrder = -1
    const farMesh = instanced(farGeo, mat, fleet.length, fTeam, fLight, false)
    const fanMat = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false })
    const fan = new THREE.InstancedMesh(fanGeometry(), fanMat, MAX_SCAN)
    fan.count = 0
    fan.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
    fan.setColorAt(0, new THREE.Color())
    fan.renderOrder = 2
    return { near, body, head, wheel, farMesh, fan, shade, team, light, fTeam, fLight, mat }
  }, [gltf, far])
  useEffect(
    () => () => {
      ;(rig.shade.material as THREE.Material).dispose()
      for (const m of [rig.body, rig.head, rig.wheel, rig.farMesh, rig.fan, rig.shade]) {
        m.geometry.dispose()
        m.dispose()
      }
      rig.mat.dispose()
      ;(rig.fan.material as THREE.Material).dispose()
    },
    [rig],
  )

  const tmp = useMemo(
    () => ({
      world: { cam: new THREE.Vector3(), player: null, ahead: null, movers: [] } as FleetWorld,
      last: new THREE.Vector3(),
      vel: new THREE.Vector3(),
      ahead: new THREE.Vector3(),
      haveLast: false,
      frustum: new THREE.Frustum(),
      pv: new THREE.Matrix4(),
      sphere: new THREE.Sphere(new THREE.Vector3(), 1.4),
      M: new THREE.Matrix4(),
      B: new THREE.Matrix4(),
      R: new THREE.Matrix4(),
      X: new THREE.Matrix4(),
      left: new THREE.Vector3(),
      at: new THREE.Vector3(),
      c: new THREE.Color(),
      s: new THREE.Vector3(SCALE, SCALE, SCALE),
      S: new THREE.Matrix4(),
      sd: new THREE.Vector3(),
      sx: new THREE.Vector3(),
      v: new THREE.Vector3(),
      near: [] as number[],
    }),
    [],
  )

  useFrame((_, rawDt) => {
    const dt = Math.min(rawDt, 0.1)
    time.value += dt
    const t = tmp
    // ── The world the fleet steers in: the camera, the player (and where they'll be in a second), the twins ──
    const w = t.world
    w.cam.copy(camera.position)
    if (view.ready) {
      if (t.haveLast && dt > 0) t.vel.lerp(t.at.copy(view.pos).sub(t.last).divideScalar(dt), Math.min(1, dt * 6))
      t.last.copy(view.pos)
      t.haveLast = true
      w.player = view.pos
      w.ahead = t.ahead.copy(view.pos).addScaledVector(t.vel, 1).sub(view.pos).clampLength(0, 15).add(view.pos)
    } else w.player = w.ahead = null
    w.movers.length = 0
    for (const n of Object.values(TWIN_NPCS)) if (n.ready) w.movers.push({ p: n.pos, r: 3.4 })
    if (useOnFoot.getState().onFoot) w.movers.push({ p: view.roverPos, r: 3 })
    stepFleet(dt, w)

    // ── Draw: near ones in full, far ones coarse, none off screen ──
    t.frustum.setFromProjectionMatrix(t.pv.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse))
    const { axle, neck } = rig.near
    let nn = 0,
      nf = 0,
      ns = 0,
      nsh = 0
    // the shadows: away from the Sun along the ground, as long as it casts them (faded out at night)
    const night = dayNight.k
    const team = rig.team.array as Float32Array,
      light = rig.light.array as Float32Array,
      fTeam = rig.fTeam.array as Float32Array,
      fLight = rig.fLight.array as Float32Array
    for (const r of fleet) {
      // (far ones step a few times a second: drawn moved on by their speed meanwhile)
      t.at.copy(r.pos).addScaledVector(r.fwd, r.speed * Math.min(r.ext, 0.6))
      const d = t.at.distanceTo(w.cam)
      if (d > FAR_DRAW) continue
      t.sphere.center.copy(t.at).addScaledVector(r.up, 0.9)
      if (!t.frustum.intersectsSphere(t.sphere)) continue
      // its frame: +z forward, +y up, +x its left
      t.left.crossVectors(r.up, r.fwd)
      t.B.makeBasis(t.left, r.up, r.fwd).setPosition(t.at)
      t.B.scale(t.s)
      // the body leans and banks about the axle
      t.M.copy(t.B)
        .multiply(t.X.makeTranslation(axle.x, axle.y, axle.z))
        .multiply(t.R.makeRotationX(r.lean))
        .multiply(t.X.makeRotationZ(r.roll))
        .multiply(t.X.makeTranslation(-axle.x, -axle.y, -axle.z))
      if (d < SHADOW_DRAW && night < 0.99) {
        // (the Sun's direction on its ground; the shadow's length from its height over the Sun's elevation)
        const su = skyFrame.sun.dot(r.up)
        if (su > 0.02) {
          t.sd.copy(skyFrame.sun).addScaledVector(r.up, -su).negate()
          const flat = t.sd.length()
          t.sd.divideScalar(Math.max(flat, 1e-4))
          const len = Math.min(WORKER_HEIGHT / Math.max(su / Math.max(flat, 1e-4), SUN_TAN_MIN), 12)
          t.sx.crossVectors(r.up, t.sd)
          t.S.makeBasis(t.sx, r.up, t.sd).scale(t.v.set(0.72, 1, len)).setPosition(t.v.copy(t.at).addScaledVector(r.up, 0.04))
          rig.shade.setMatrixAt(nsh, t.S)
          rig.shade.setColorAt(nsh, t.c.setRGB((1 - night) * THREE.MathUtils.smoothstep(su, 0.02, 0.08), 0, 0))
          nsh++
        }
      }
      const tc = TEAM[r.home]
      const lc = LIGHT[r.state]
      let level = r.state === 3 ? 0.35 + 0.35 * Math.sin(time.value * 1.6 + r.id) : 1
      if (r.state === 2) level += 3 // (scanning: the shader's flag)
      if (d < NEAR_DRAW && nn < MAX_NEAR) {
        const i = nn++
        rig.body.setMatrixAt(i, t.M)
        rig.wheel.setMatrixAt(i, t.R.copy(t.M).multiply(t.X.makeTranslation(axle.x, axle.y, axle.z)).multiply(t.X.makeRotationX(r.wheel)))
        const H = t.R.copy(t.M).multiply(t.X.makeTranslation(neck.x, neck.y, neck.z)).multiply(t.X.makeRotationY(r.headYaw)).multiply(t.X.makeRotationX(r.headPitch))
        rig.head.setMatrixAt(i, H)
        team.set([tc.r, tc.g, tc.b, (r.id * 0.6180339) % 1], i * 4)
        light.set([lc.r, lc.g, lc.b, level], i * 4)
        if (r.scan > 0.02 && ns < MAX_SCAN) {
          // the fan from between its eyes, tipped down onto what it scans, ~3.5 m long
          H.multiply(t.X.makeTranslation(0, 0.18, 0.5)).multiply(t.X.makeRotationX(0.42)).multiply(t.X.makeScale(3.2, 1, 3.2))
          rig.fan.setMatrixAt(ns, H)
          rig.fan.setColorAt(ns, t.c.setRGB(0.25, 0.85, 1).multiplyScalar(0.6 * r.scan))
          ns++
        }
      } else {
        const i = nf++
        rig.farMesh.setMatrixAt(i, t.M)
        fTeam.set([tc.r, tc.g, tc.b, (r.id * 0.6180339) % 1], i * 4)
        fLight.set([lc.r, lc.g, lc.b, level], i * 4)
      }
    }
    for (const m of [rig.body, rig.head, rig.wheel]) {
      m.count = nn
      m.instanceMatrix.needsUpdate = true
      if (nn) m.computeBoundingSphere()
    }
    rig.team.needsUpdate = rig.light.needsUpdate = nn > 0
    rig.farMesh.count = nf
    rig.farMesh.instanceMatrix.needsUpdate = true
    if (nf) rig.farMesh.computeBoundingSphere()
    rig.fTeam.needsUpdate = rig.fLight.needsUpdate = nf > 0
    rig.shade.count = nsh
    rig.shade.instanceMatrix.needsUpdate = true
    if (rig.shade.instanceColor) rig.shade.instanceColor.needsUpdate = true
    if (nsh) rig.shade.computeBoundingSphere()
    rig.fan.count = ns
    rig.fan.instanceMatrix.needsUpdate = true
    if (rig.fan.instanceColor) rig.fan.instanceColor.needsUpdate = true
    if (ns) rig.fan.computeBoundingSphere()
  })

  return (
    <>
      <primitive object={rig.body} />
      <primitive object={rig.head} />
      <primitive object={rig.wheel} />
      <primitive object={rig.farMesh} />
      <primitive object={rig.fan} />
      <primitive object={rig.shade} />
    </>
  )
}

export function Workers() {
  setup()
  useEffect(() => {
    if (import.meta.env.DEV) Object.assign(window, { __workers: { fleet, network, YARDS, summary: fleetSummary } })
  }, [])
  return (
    <>
      <Fleet />
      <WorkerLanes />
    </>
  )
}
