import { useMemo } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { CENTRE, chartPoint, frameAt, PLANET_R } from './planet'
import { skyFrame } from './skyFrame'
import { MOON_GRAVITY } from './constants'
import type { RoverPose } from '../rover/RoverVehicle'

/**
 * Life on and over the little moon, so the world doesn't sit still. The horizon is only 30–60 m away from
 * the driving camera (the moon is 1.2 km round), so what's happening is overhead and close by:
 *  - shuttles: two ~10 m ships circling the moon 38–50 m up on their own orbits, engine glowing, red and
 *    green navigation lights and a white strobe blinking — they pass over every minute or so;
 *  - launches: every ~45 s a rocket lifts off from a pad 110–160 m away, ahead of the camera, its flame flickering, rising
 *    over the horizon and pitching over, leaving an exhaust trail that hangs and fades;
 *  - satellites glinting as they cross the stars, and a brighter station with its lights every ~2 min;
 *  - micrometeorite impacts (real on the airless Moon): every 10–20 s, near the player and in view, a
 *    sharp flash and a spray of ejecta flying out on ballistic arcs.
 * Everything is a handful of small meshes and GPU particle systems (positions worked out in the shaders).
 * Kept always visible (scaled to nothing when idle): hidden objects aren't precompiled behind the loader.
 */
export function Life({ player }: { player: React.RefObject<RoverPose> }) {
  return (
    <>
      <Shuttles />
      <Launches player={player} />
      <Satellites />
      <Impacts player={player} />
    </>
  )
}

const tmp = new THREE.Vector3()
const tmp2 = new THREE.Vector3()

// ── Shuttles ──────────────────────────────────────────────────────────────────────────────────────────────
function shuttleMesh() {
  const g = new THREE.Group()
  const hull = new THREE.MeshStandardMaterial({ color: '#c9ccd2', metalness: 0.7, roughness: 0.35 })
  const dark = new THREE.MeshStandardMaterial({ color: '#2b2e34', metalness: 0.5, roughness: 0.5 })
  const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.55, 2.4, 4, 12).rotateZ(Math.PI / 2), hull)
  const wing = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.08, 3.6), dark)
  wing.position.set(-0.3, -0.1, 0)
  const fin = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.9, 0.08), dark)
  fin.position.set(-1.2, 0.55, 0)
  g.add(body, wing, fin)
  const glow = (color: string, size: number) => {
    const m = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: glowTexture(),
        color: new THREE.Color(color),
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        toneMapped: false,
        fog: false,
      }),
    )
    m.scale.setScalar(size)
    return m
  }
  const engine = glow('#8fc8ff', 2.6)
  engine.position.set(-1.9, 0, 0)
  const red = glow('#ff3b30', 1.1)
  red.position.set(-0.3, -0.1, -1.85)
  const green = glow('#38ff6a', 1.1)
  green.position.set(-0.3, -0.1, 1.85)
  const strobe = glow('#ffffff', 1.6)
  strobe.position.set(-1.2, 1.05, 0)
  g.add(engine, red, green, strobe)
  g.scale.setScalar(2.4) // (a ~10 m ship: read as a ship, not a dot, 40 m up)
  return { g, engine, red, green, strobe }
}

function Shuttles() {
  const ships = useMemo(
    () =>
      [
        { n: new THREE.Vector3(0.3, 0.2, 1).normalize(), h: 38, speed: 24, phase: 0 },
        { n: new THREE.Vector3(-0.8, 0.35, 0.4).normalize(), h: 50, speed: -20, phase: 2.4 },
      ].map((o) => {
        const a = new THREE.Vector3(0, 1, 0).cross(o.n).normalize()
        const b = new THREE.Vector3().crossVectors(o.n, a)
        return { ...o, a, b, ...shuttleMesh() }
      }),
    [],
  )
  useFrame(({ clock }) => {
    const t = clock.elapsedTime
    if (import.meta.env.DEV) Object.assign(window, { __ships: ships.map((s) => s.g) }) // (QA: scripts/qa/life.js)
    for (const s of ships) {
      const r = PLANET_R + s.h
      const th = s.phase + (s.speed / r) * t
      const pos = tmp.copy(s.a).multiplyScalar(Math.cos(th)).addScaledVector(s.b, Math.sin(th))
      s.g.position.copy(pos).multiplyScalar(r).add(CENTRE)
      // Facing along its path, belly to the ground.
      const fwd = tmp2.copy(s.a).multiplyScalar(-Math.sin(th)).addScaledVector(s.b, Math.cos(th)).multiplyScalar(Math.sign(s.speed))
      s.g.up.copy(pos)
      s.g.lookAt(s.g.position.x + fwd.x, s.g.position.y + fwd.y, s.g.position.z + fwd.z)
      s.g.rotateY(-Math.PI / 2) // (the model's nose is +x)
      // Lights: red/green steady with a slow pulse, the strobe a double flash every 1.5 s, the engine flickering.
      const k = t + s.phase
      s.strobe.visible = k % 1.5 < 0.06 || (k % 1.5 > 0.18 && k % 1.5 < 0.24)
      const pulse = 0.85 + 0.15 * Math.sin(k * 3)
      s.red.scale.setScalar(1.1 * pulse)
      s.green.scale.setScalar(1.1 * pulse)
      s.engine.scale.setScalar(2.4 + 0.4 * Math.sin(k * 31) * Math.sin(k * 17))
    }
  })
  return (
    <>
      {ships.map((s, i) => (
        <primitive key={i} object={s.g} />
      ))}
    </>
  )
}

// ── Launches ──────────────────────────────────────────────────────────────────────────────────────────────
const LAUNCH_EVERY = 45 // s
// (Pads all over the moon: each launch is from one 110–160 m from the player, somewhere ahead of the camera
// — near enough that the rocket clears the horizon within seconds; this moon's horizon is that close.)
const BURN = 26 // s of climb shown
const TRAIL = 900 // exhaust puffs kept

function Launches({ player }: { player: React.RefObject<RoverPose> }) {
  const { rocket, flame, trail, mat } = useMemo(() => {
    const rocket = new THREE.Group()
    const white = new THREE.MeshStandardMaterial({ color: '#eceae4', roughness: 0.5, metalness: 0.2 })
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 0.7, 7, 14), white)
    body.position.y = 3.5
    const nose = new THREE.Mesh(new THREE.ConeGeometry(0.7, 2, 14), white)
    nose.position.y = 8
    rocket.add(body, nose)
    const flame = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: glowTexture(),
        color: new THREE.Color(1, 0.72, 0.38).multiplyScalar(3),
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        toneMapped: false,
        fog: false,
      }),
    )
    flame.center.set(0.5, 0.9)
    rocket.add(flame)
    // The exhaust trail: puffs left along the path, swelling and fading (a ring buffer; GPU fades them).
    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(TRAIL * 3), 3))
    geo.setAttribute('aBirth', new THREE.BufferAttribute(new Float32Array(TRAIL).fill(-1e6), 1))
    const mat = new THREE.ShaderMaterial({
      uniforms: { uTime: { value: 0 }, uScale: { value: 600 } },
      transparent: true,
      depthWrite: false,
      vertexShader: `attribute float aBirth; uniform float uTime, uScale; varying float vA;
void main() {
  float age = uTime - aBirth;
  vA = age < 0.0 ? 0.0 : (1.0 - smoothstep(2.0, 14.0, age)) * smoothstep(0.0, 0.3, age);
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  gl_PointSize = clamp((2.0 + age * 1.6) * uScale / -mv.z, 1.0, 140.0);
  gl_Position = projectionMatrix * mv;
}`,
      fragmentShader: `varying float vA; void main() {
  vec2 q = gl_PointCoord * 2.0 - 1.0; float r = dot(q, q); if (r > 1.0) discard;
  gl_FragColor = vec4(vec3(0.82, 0.8, 0.78), exp(-r * 2.5) * vA * 0.32);
}`,
    })
    const trail = new THREE.Points(geo, mat)
    trail.frustumCulled = false
    return { rocket, flame, trail, mat }
  }, [])
  const st = useMemo(
    () => ({ site: -1, pad: new THREE.Vector3(), start: -1e6, head: 0, last: 0, up: new THREE.Vector3(), east: new THREE.Vector3(), pos: new THREE.Vector3() }),
    [],
  )
  useFrame(({ clock, size, camera }) => {
    const t = clock.elapsedTime
    mat.uniforms.uTime.value = t
    mat.uniforms.uScale.value = size.height * 0.9
    if (import.meta.env.DEV) Object.assign(window, { __launch: { site: st.pad, k: t - st.start, rocket } }) // (QA: scripts/qa/life.js)
    const pl = player.current
    if (t > st.start + LAUNCH_EVERY && pl.ready) {
      st.site++
      st.start = t
      const f0 = frameAt(pl.position)
      camera.getWorldDirection(tmp)
      tmp.addScaledVector(f0.up, -tmp.dot(f0.up)).normalize()
      tmp.applyAxisAngle(f0.up, (Math.random() - 0.5) * 1.6)
      const d = (110 + Math.random() * 50) / PLANET_R // rad round the moon
      const u = tmp2.copy(pl.position).sub(CENTRE).normalize()
      u.multiplyScalar(Math.cos(d)).addScaledVector(tmp, Math.sin(d)).normalize()
      st.pad.copy(chartPointFromDir(u))
      const f = frameAt(st.pad)
      st.up.copy(f.up)
      st.east.copy(f.east)
    }
    const k = t - st.start
    if (k > BURN || st.site < 0) {
      rocket.scale.setScalar(1e-6)
      return
    }
    // Climb: accelerating up, pitching over toward the east as it goes.
    const h = 0.5 * 2.6 * k * k + 2
    const along = Math.max(0, h - 40) * 0.35
    st.pos.copy(st.pad).addScaledVector(st.up, h).addScaledVector(st.east, along)
    rocket.position.copy(st.pos)
    rocket.scale.setScalar(1)
    rocket.up.copy(st.east)
    const dir = tmp
      .copy(st.up)
      .addScaledVector(st.east, h > 40 ? 0.35 : 0)
      .normalize()
    rocket.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir)
    const flick = 0.85 + 0.15 * Math.sin(t * 47) * Math.sin(t * 23)
    flame.scale.set(3.2 * flick, 9 * flick, 1)
    // Exhaust puffs, ~30 a second, left where the tail was.
    const pos = trail.geometry.getAttribute('position') as THREE.BufferAttribute
    const birth = trail.geometry.getAttribute('aBirth') as THREE.BufferAttribute
    while (st.last < t) {
      st.last += 1 / 30
      const i = st.head++ % TRAIL
      tmp2.copy(st.pos).addScaledVector(dir, -0.5)
      pos.setXYZ(i, tmp2.x + (Math.random() - 0.5) * 1.2, tmp2.y + (Math.random() - 0.5) * 1.2, tmp2.z + (Math.random() - 0.5) * 1.2)
      birth.setX(i, st.last)
    }
    pos.needsUpdate = birth.needsUpdate = true
  })
  return (
    <>
      <primitive object={rocket} />
      <primitive object={trail} />
    </>
  )
}

// ── Satellites and the station ───────────────────────────────────────────────────────────────────────────
const SATS = 10
function Satellites() {
  const { points, orbits } = useMemo(() => {
    const orbits = Array.from({ length: SATS + 1 }, (_, i) => {
      const n = new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize()
      const a = new THREE.Vector3().randomDirection().cross(n).normalize()
      const b = new THREE.Vector3().crossVectors(n, a)
      // (the last is the station: slower, brighter, lit)
      return { a, b, w: i === SATS ? 0.05 : 0.02 + Math.random() * 0.05, ph: Math.random() * 6.28 }
    })
    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array((SATS + 1) * 3), 3))
    geo.setAttribute(
      'aSize',
      new THREE.BufferAttribute(
        Float32Array.from({ length: SATS + 1 }, (_, i) => (i === SATS ? 7 : 2.4)),
        1,
      ),
    )
    geo.setAttribute(
      'aSeed',
      new THREE.BufferAttribute(
        Float32Array.from({ length: SATS + 1 }, () => Math.random() * 10),
        1,
      ),
    )
    const points = new THREE.Points(
      geo,
      new THREE.ShaderMaterial({
        uniforms: { uTime: { value: 0 } },
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        vertexShader: `attribute float aSize; attribute float aSeed; uniform float uTime; varying float vB; varying float vStation;
void main() {
  vStation = step(5.0, aSize);
  // A tumbling satellite glints now and then; the station shows its lights.
  vB = vStation > 0.5 ? 1.0 : 0.45 + 0.55 * pow(max(0.0, sin(uTime * (0.7 + aSeed * 0.2) + aSeed * 7.0)), 18.0) + 0.25;
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  gl_PointSize = aSize;
  gl_Position = projectionMatrix * mv;
}`,
        fragmentShader: `uniform float uTime; varying float vB; varying float vStation;
void main() {
  vec2 q = gl_PointCoord * 2.0 - 1.0; float r = dot(q, q); if (r > 1.0) discard;
  vec3 c = vec3(0.95, 0.97, 1.0);
  if (vStation > 0.5 && fract(uTime * 0.8) < 0.08) c = vec3(1.0, 0.3, 0.25) * 2.0; // its beacon
  gl_FragColor = vec4(c * vB * exp(-r * 3.0), 1.0);
}`,
        toneMapped: false,
      }),
    )
    points.frustumCulled = false
    points.renderOrder = 904
    return { points, orbits }
  }, [])
  useFrame(({ clock, camera }) => {
    const t = clock.elapsedTime
    ;(points.material as THREE.ShaderMaterial).uniforms.uTime.value = t
    const pos = points.geometry.getAttribute('position') as THREE.BufferAttribute
    orbits.forEach((o, i) => {
      const th = o.ph + o.w * t
      tmp.copy(o.a).multiplyScalar(Math.cos(th)).addScaledVector(o.b, Math.sin(th))
      tmp.applyQuaternion(skyFrame.q) // (they move with the sky, among its stars)
      tmp.multiplyScalar(1800).add(camera.position)
      pos.setXYZ(i, tmp.x, tmp.y, tmp.z)
    })
    pos.needsUpdate = true
  })
  return <primitive object={points} />
}

// ── Micrometeorite impacts ───────────────────────────────────────────────────────────────────────────────
const EJECTA = 70
function Impacts({ player }: { player: React.RefObject<RoverPose> }) {
  const { flash, spray, mat } = useMemo(() => {
    const flash = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: glowTexture(),
        color: new THREE.Color(0.85, 0.92, 1).multiplyScalar(5),
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        toneMapped: false,
        fog: false,
      }),
    )
    flash.scale.setScalar(1e-6)
    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(EJECTA * 3), 3))
    const vel = new Float32Array(EJECTA * 3)
    geo.setAttribute('aVel', new THREE.BufferAttribute(vel, 3))
    const mat = new THREE.ShaderMaterial({
      uniforms: { uTime: { value: -100 }, uUp: { value: new THREE.Vector3(0, 1, 0) }, uG: { value: MOON_GRAVITY }, uScale: { value: 600 } },
      transparent: true,
      depthWrite: false,
      vertexShader: `attribute vec3 aVel; uniform float uTime, uG, uScale; uniform vec3 uUp; varying float vA;
void main() {
  float t = uTime;
  vec3 p = position + aVel * t - uUp * (0.5 * uG * t * t);
  vA = (t < 0.0 || t > 3.5) ? 0.0 : (1.0 - smoothstep(1.5, 3.5, t));
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  gl_PointSize = clamp(0.12 * uScale / -mv.z, 1.0, 12.0);
  gl_Position = projectionMatrix * mv;
}`,
      fragmentShader: `varying float vA; void main() {
  vec2 q = gl_PointCoord * 2.0 - 1.0; float r = dot(q, q); if (r > 1.0) discard;
  gl_FragColor = vec4(vec3(0.75, 0.72, 0.68), vA);
}`,
    })
    const spray = new THREE.Points(geo, mat)
    spray.frustumCulled = false
    return { flash, spray, mat }
  }, [])
  const st = useMemo(() => ({ next: 12, at: -100, where: new THREE.Vector3() }), [])
  useFrame(({ clock, camera, size }) => {
    const t = clock.elapsedTime
    const p = player.current
    mat.uniforms.uScale.value = size.height
    if (t > st.next && p.ready) {
      st.next = t + 10 + Math.random() * 10
      st.at = t
      // Somewhere 25–70 m off, in front of the camera.
      const f = frameAt(p.position)
      camera.getWorldDirection(tmp)
      tmp.addScaledVector(f.up, -tmp.dot(f.up)).normalize()
      const side = tmp2.crossVectors(tmp, f.up)
      const d = 25 + Math.random() * 45
      st.where
        .copy(p.position)
        .addScaledVector(tmp, d)
        .addScaledVector(side, (Math.random() - 0.5) * d * 0.8)
      st.where.copy(chartPointFromDir(tmp2.copy(st.where).sub(CENTRE).normalize())) // (on the ground there)
      const up = frameAt(st.where).up
      mat.uniforms.uUp.value.copy(up)
      const pos = spray.geometry.getAttribute('position') as THREE.BufferAttribute
      const vel = spray.geometry.getAttribute('aVel') as THREE.BufferAttribute
      const fr = frameAt(st.where)
      for (let i = 0; i < EJECTA; i++) {
        pos.setXYZ(i, st.where.x, st.where.y + 0.05, st.where.z)
        const a = Math.random() * Math.PI * 2,
          el = 0.5 + Math.random() * 0.8,
          v = 2 + Math.random() * 4
        tmp
          .copy(fr.east)
          .multiplyScalar(Math.cos(a) * Math.cos(el) * v)
          .addScaledVector(fr.south, Math.sin(a) * Math.cos(el) * v)
          .addScaledVector(up, Math.sin(el) * v)
        vel.setXYZ(i, tmp.x, tmp.y, tmp.z)
      }
      pos.needsUpdate = vel.needsUpdate = true
      flash.position.copy(st.where).addScaledVector(up, 0.3)
    }
    const k = t - st.at
    mat.uniforms.uTime.value = k
    flash.scale.setScalar(k >= 0 && k < 0.25 ? 3.5 * (1 - k / 0.25) + 0.5 : 1e-6)
  })
  return (
    <>
      <primitive object={flash} />
      <primitive object={spray} />
    </>
  )
}

/** The ground point (world) in direction d from the moon's centre (via the chart: planet.ts). */
function chartPointFromDir(d: THREE.Vector3) {
  const a = Math.acos(THREE.MathUtils.clamp(d.y, -1, 1))
  const s = Math.hypot(d.x, d.z) || 1
  return chartPoint((d.x / s) * a * PLANET_R, (d.z / s) * a * PLANET_R)
}

let glow: THREE.Texture | null = null
/** A soft round glow (sprites: engine, lights, flame, impact flash), made once. */
function glowTexture() {
  if (glow) return glow
  const c = document.createElement('canvas')
  c.width = c.height = 64
  const g = c.getContext('2d')!
  const grd = g.createRadialGradient(32, 32, 0, 32, 32, 32)
  grd.addColorStop(0, 'rgba(255,255,255,1)')
  grd.addColorStop(0.25, 'rgba(255,255,255,0.55)')
  grd.addColorStop(1, 'rgba(255,255,255,0)')
  g.fillStyle = grd
  g.fillRect(0, 0, 64, 64)
  glow = new THREE.CanvasTexture(c)
  return glow
}
