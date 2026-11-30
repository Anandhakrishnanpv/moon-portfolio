import { useEffect, useMemo, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { CENTRE, PLANET_R, altitude, chartPoint, frameAt, groundPoint, keepAbove } from '../world/planet'
import { MOON_GRAVITY } from '../world/constants'
import { STATIONS } from '../../content/stations'
import { MOTHERSHIP_DIR } from '../sky/Mothership'
import { skyFrame } from '../world/skyFrame'
import { fly, useFlight } from '../../systems/flight/flight'
import { useReveal } from '../../stores/reveal'
import { useTour } from '../../systems/tour/tour'
import { useMap } from '../../systems/map/pauseMap'
import { controls } from '../../systems/input/controls'
import type { RoverPose } from '../rover/RoverVehicle'

/**
 * The rocket: a small crewed lander-ascent vehicle of our own design, standing on four legs beside the
 * Certifications station. Key 2 hands the controls (and the camera, flown across: no cut) from the rover to it and
 * back.
 *
 * Flown as a body in space is: the main engine pushes along its nose, the moon's gravity pulls toward the centre
 * (1.62 m/s² at the surface, falling off with the square of the distance — the escape speed of this little moon is
 * ~25 m/s), and nothing else: no air, no drag; what speed it has, it keeps until a burn takes it away. It turns on
 * reaction-control torque (pitch, yaw, roll), with stability assist damping the turn once the keys are let go. It
 * stands on its legs, takes off, flies and sets down again (gently: the legs take the shock). The mothership, which
 * otherwise rides with the sky, is given a true place ~9.5 km off once the rocket is flown (sky/Mothership.tsx), so
 * it can be flown to and seen up close.
 *
 * Keys: Space thrust · Shift boost · W/S pitch · A/D yaw · Q/E roll · X retro (RCS against the drift) · 2 rover.
 */
const STATION = STATIONS.find((s) => s.id === 'certifications')!
const SPOT = { x: STATION.x - 17, z: STATION.z + 13 } // (chart m: beside the station, clear of its pad)
const MAIN = 16 // m/s² from the main engine at full throttle (~10× the surface gravity: it leaps)
const BOOST = 4.5 // × with Shift, for the long run out to the mothership
const RCS = 2.4 // rad/s² of turn
const MAX_W = 1.5 // rad/s
const RETRO = 7 // m/s² from the RCS thrusters, against the drift (X)
const COM = 6 // m: the centre of mass above the feet
const H = 15.2 // m: the whole stack
const TRUE_DISTANCE = 9500

// ── The model: body, nose, interstage band, engine bell, fins, legs, windows (metres, feet at y = 0) ──
function buildRocket() {
  const g = new THREE.Group()
  const white = new THREE.MeshStandardMaterial({ color: 0xe9e5dc, roughness: 0.42, metalness: 0.08 })
  const dark = new THREE.MeshStandardMaterial({ color: 0x2b2e34, roughness: 0.38, metalness: 0.65 })
  const accent = new THREE.MeshStandardMaterial({ color: 0xff6a2b, roughness: 0.5, metalness: 0.1 })
  const steel = new THREE.MeshStandardMaterial({ color: 0x9aa1a8, roughness: 0.3, metalness: 0.9 })
  const glass = new THREE.MeshStandardMaterial({ color: 0x0b1626, roughness: 0.08, metalness: 0.4, emissive: new THREE.Color(0x3b6dff), emissiveIntensity: 0.35 })
  const add = (geo: THREE.BufferGeometry, mat: THREE.Material, y: number, f?: (m: THREE.Mesh) => void) => {
    const m = new THREE.Mesh(geo, mat)
    m.position.y = y
    m.castShadow = true
    m.receiveShadow = true
    f?.(m)
    g.add(m)
    return m
  }
  const R0 = 1.15
  // engine: the bell, its throat, the thrust structure
  add(new THREE.CylinderGeometry(0.42, 0.98, 1.5, 32, 1, true), dark, 1.55, (m) => ((m.material as THREE.Material).side = THREE.DoubleSide))
  add(new THREE.CylinderGeometry(0.5, 0.42, 0.5, 24), steel, 2.5)
  add(new THREE.CylinderGeometry(R0 * 0.92, 0.6, 0.7, 32), dark, 2.95)
  // the body: lower tank (white), a band, the upper stage, the cabin
  add(new THREE.CylinderGeometry(R0, R0, 5.2, 40), white, 5.9)
  add(new THREE.CylinderGeometry(R0 + 0.02, R0 + 0.02, 0.36, 40), accent, 8.3)
  add(new THREE.CylinderGeometry(R0, R0, 2.4, 40), white, 9.68)
  add(new THREE.CylinderGeometry(R0 + 0.015, R0 + 0.015, 0.12, 40), dark, 10.94)
  // the nose: an ogive (lathe), the cabin in its lower half
  const prof: THREE.Vector2[] = []
  for (let i = 0; i <= 24; i++) {
    const t = i / 24
    const r = R0 * Math.sqrt(Math.max(0, 1 - t * t)) * (1 - 0.08 * t)
    prof.push(new THREE.Vector2(Math.max(0.02, r), t * (H - 11)))
  }
  add(new THREE.LatheGeometry(prof, 40), white, 11)
  add(new THREE.SphereGeometry(0.09, 12, 8), accent, H - 0.02)
  // cabin windows: a row of four, round
  for (let i = 0; i < 4; i++) {
    const a = -0.55 + i * 0.37
    add(new THREE.CylinderGeometry(0.16, 0.16, 0.06, 20), glass, 11.75, (m) => {
      const out = new THREE.Vector3(Math.sin(a), 0, Math.cos(a))
      m.position.set(out.x * (R0 * 0.93 - 0.02), 11.75, out.z * (R0 * 0.93 - 0.02))
      m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), out)
    })
  }
  // a hatch outline and a ladder
  add(new THREE.BoxGeometry(0.62, 1.0, 0.04), dark, 9.75, (m) => (m.position.z = R0 + 0.005))
  for (let y = 3.6; y < 9.2; y += 0.42) add(new THREE.BoxGeometry(0.5, 0.04, 0.04), steel, y, (m) => (m.position.z = R0 + 0.12))
  // fins: four, swept
  const fin = new THREE.Shape()
  fin.moveTo(0, 0)
  fin.lineTo(1.25, -0.6)
  fin.lineTo(1.25, 0.2)
  fin.lineTo(0, 2.6)
  fin.closePath()
  const finGeo = new THREE.ExtrudeGeometry(fin, { depth: 0.08, bevelEnabled: false })
  finGeo.translate(0, 0, -0.04)
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2 + Math.PI / 4
    add(finGeo, i % 2 ? white : accent, 3.4, (m) => {
      m.rotation.y = -a
      m.position.set(Math.cos(a) * (R0 - 0.02), 3.4, Math.sin(a) * (R0 - 0.02))
    })
  }
  // legs: struts out from under the fins to round pads
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2 + Math.PI / 4
    const top = new THREE.Vector3(Math.cos(a) * R0 * 0.95, 3.3, Math.sin(a) * R0 * 0.95)
    const foot = new THREE.Vector3(Math.cos(a) * 3.0, 0.12, Math.sin(a) * 3.0)
    const len = top.distanceTo(foot)
    const strut = add(new THREE.CylinderGeometry(0.07, 0.09, len, 10), steel, 0)
    strut.position.copy(top).add(foot).multiplyScalar(0.5)
    strut.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), top.clone().sub(foot).normalize())
    const brace = add(new THREE.CylinderGeometry(0.05, 0.05, 1.9, 8), steel, 0)
    const mid = top.clone().lerp(foot, 0.55)
    const root = new THREE.Vector3(Math.cos(a) * R0 * 0.9, 2.2, Math.sin(a) * R0 * 0.9)
    brace.position.copy(mid).add(root).multiplyScalar(0.5)
    brace.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), mid.clone().sub(root).normalize())
    brace.scale.y = mid.distanceTo(root) / 1.9
    add(new THREE.CylinderGeometry(0.42, 0.48, 0.14, 20), dark, 0.07, (m) => m.position.set(foot.x, 0.07, foot.z))
  }
  return g
}

// The exhaust: a hot core inside a longer, cooler plume, flickering; its length the throttle.
const FLAME_VS = /* glsl */ `
varying vec2 vUv;
void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`
const FLAME_FS = /* glsl */ `
uniform float uT; uniform float uK; uniform vec3 uHot; uniform vec3 uCool;
varying vec2 vUv;
void main() {
  float y = vUv.y; // 1 at the nozzle, 0 at the tip
  float n = sin(vUv.x * 40.0 + uT * 50.0) * 0.5 + sin(vUv.x * 17.0 - uT * 31.0) * 0.5;
  float a = pow(y, 1.6) * (0.75 + 0.25 * n) * uK;
  vec3 c = mix(uCool, uHot, pow(y, 2.5));
  gl_FragColor = vec4(c * a * 2.2, a);
}`

export function Rocket({ rover }: { rover: React.RefObject<RoverPose> }) {
  const { camera } = useThree()
  const model = useMemo(buildRocket, [])
  const flame = useMemo(() => {
    const mk = (r: number, len: number, hot: number, cool: number) => {
      const geo = new THREE.CylinderGeometry(r * 0.35, r, len, 24, 1, true)
      geo.translate(0, -len / 2, 0)
      const mat = new THREE.ShaderMaterial({
        vertexShader: FLAME_VS,
        fragmentShader: FLAME_FS,
        uniforms: { uT: { value: 0 }, uK: { value: 0 }, uHot: { value: new THREE.Color(hot) }, uCool: { value: new THREE.Color(cool) } },
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        fog: false,
      })
      const m = new THREE.Mesh(geo, mat)
      m.position.y = 0.82
      m.frustumCulled = false
      return m
    }
    const g = new THREE.Group()
    const core = mk(0.62, 2.6, 0xfff6e0, 0xffa040)
    const plume = mk(1.0, 7, 0xffd9a0, 0x3a5cff)
    g.add(plume, core)
    const light = new THREE.PointLight(0xffb070, 0, 40, 2)
    light.position.y = -1
    g.add(light)
    return { g, core, plume, light }
  }, [])
  useEffect(() => void model.add(flame.g), [model, flame])

  // the state: where (the feet), how fast, which way, how fast it turns (in its own frame)
  const st = useMemo(() => {
    const p = chartPoint(SPOT.x, SPOT.z)
    const f = frameAt(p)
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), f.up)
    // turned so its ladder faces the station
    q.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), 2.2))
    return { p, v: new THREE.Vector3(), q, w: new THREE.Vector3(), throttle: 0, landed: true, keys: new Set<string>(), cam: null as null | { p: THREE.Vector3; q: THREE.Quaternion; u: number }, off: new THREE.Vector3(), up: new THREE.Vector3(), fov: 62 }
  }, [])
  const t = useMemo(() => ({ a: new THREE.Vector3(), b: new THREE.Vector3(), c: new THREE.Vector3(), n: new THREE.Vector3(), top: new THREE.Vector3(), up: new THREE.Vector3(), q: new THREE.Quaternion(), q2: new THREE.Quaternion(), m: new THREE.Matrix4() }), [])
  const group = useRef<THREE.Group>(null)
  if (import.meta.env.DEV) (globalThis as unknown as { __rocket: typeof st }).__rocket = st

  // key 2: to the rocket and back; the keys it flies by
  useEffect(() => {
    const onDown = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement | null)?.closest?.('input, textarea, [contenteditable]')) return
      if (e.code === 'Digit2' || e.code === 'Numpad2') {
        if (e.repeat) return
        const rv = useReveal.getState()
        if (!rv.started || rv.stage !== 'done' || useTour.getState().mode !== 'explore' || useMap.getState().open) return
        const on = !useFlight.getState().on
        if (on) {
          // the camera flies over from wherever it is
          st.cam = { p: camera.position.clone(), q: camera.quaternion.clone(), u: 0 }
          // the mothership given its true place, ~9.5 km off along where it hangs in the sky
          fly.anchor = MOTHERSHIP_DIR.clone().applyQuaternion(skyFrame.q).normalize().multiplyScalar(TRUE_DISTANCE).add(camera.position)
        } else {
          fly.glideFrom = { p: camera.position.clone(), q: camera.quaternion.clone() }
          fly.anchor = null
          st.keys.clear()
        }
        controls.setLock('rocket', on)
        useFlight.getState().set(on)
        document.body.dataset.flying = on ? '1' : '0'
        return
      }
      if (!useFlight.getState().on) return
      if (['Space', 'KeyW', 'KeyS', 'KeyA', 'KeyD', 'KeyQ', 'KeyE', 'KeyX', 'ShiftLeft', 'ShiftRight', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) {
        e.preventDefault()
        st.keys.add(e.code)
      }
    }
    const onUp = (e: KeyboardEvent) => st.keys.delete(e.code)
    const blur = () => st.keys.clear()
    addEventListener('keydown', onDown)
    addEventListener('keyup', onUp)
    addEventListener('blur', blur)
    return () => {
      removeEventListener('keydown', onDown)
      removeEventListener('keyup', onUp)
      removeEventListener('blur', blur)
      controls.setLock('rocket', false)
    }
  }, [camera, st])

  // (first of the frame: the rocket moves, then the camera takes its place — before the sky is set round it)
  useFrame(({ clock }, rawDt) => {
    const paused = useMap.getState().open
    const dt = paused ? 0 : Math.min(rawDt, 0.05)
    const on = useFlight.getState().on
    const k = st.keys
    const has = (...c: string[]) => c.some((x) => k.has(x))
    // throttle spools up and down (a real engine isn't a switch)
    const want = on && has('Space') ? 1 : 0
    st.throttle += (want - st.throttle) * (1 - Math.exp(-dt * 7))
    if (st.throttle < 0.002) st.throttle = 0
    const boost = on && has('ShiftLeft', 'ShiftRight')
    // turn input, in the rocket's own frame: x pitch, y roll, z yaw
    const ix = on ? (has('KeyW', 'ArrowUp') ? 1 : 0) - (has('KeyS', 'ArrowDown') ? 1 : 0) : 0
    const iz = on ? (has('KeyD', 'ArrowRight') ? 1 : 0) - (has('KeyA', 'ArrowLeft') ? 1 : 0) : 0
    const iy = on ? (has('KeyE') ? 1 : 0) - (has('KeyQ') ? 1 : 0) : 0
    // fixed small steps: steady at any frame rate
    const n = Math.max(1, Math.ceil(dt / (1 / 240)))
    const h = dt / n
    for (let i = 0; i < n; i++) {
      const N = t.n.set(0, 1, 0).applyQuaternion(st.q)
      // gravity at the centre of mass, falling off as 1/r²
      const com = t.a.copy(st.p).addScaledVector(N, COM)
      const r = com.distanceTo(CENTRE)
      const gk = MOON_GRAVITY * (PLANET_R / r) ** 2
      const acc = t.b.copy(CENTRE).sub(com).multiplyScalar(gk / r)
      acc.addScaledVector(N, st.throttle * MAIN * (boost ? BOOST : 1))
      // retro: the RCS pushing against the drift
      if (on && has('KeyX') && !st.landed) {
        const sp = st.v.length()
        if (sp > 0.05) acc.addScaledVector(st.v, -Math.min(RETRO, sp / h) / sp)
      }
      st.v.addScaledVector(acc, h)
      st.p.addScaledVector(st.v, h)
      // the turn: torque from the keys; let go, the stability assist takes the turn out
      const turn = (inp: number, w: number) => (inp !== 0 ? inp * RCS : -Math.sign(w) * Math.min(Math.abs(w) / h, RCS * 1.6))
      st.w.x += turn(ix, st.w.x) * h
      st.w.y += turn(iy, st.w.y) * h
      st.w.z += turn(iz, st.w.z) * h
      st.w.clampLength(0, MAX_W)
      if (!st.landed) {
        t.q.setFromAxisAngle(t.c.copy(st.w).normalize(), st.w.length() * h)
        if (st.w.lengthSq() > 1e-10) st.q.multiply(t.q).normalize()
      }
      // the ground: the feet can't go below it; landing takes the speed into the ground away (the legs' give),
      // drags the slide out, and settles it upright on its legs
      const alt = altitude(st.p, 1)
      const up = t.up.copy(st.p).sub(CENTRE).normalize()
      if (alt <= 0) {
        groundPoint(st.p, st.p, 1)
        const vn = st.v.dot(up)
        if (vn < 0) st.v.addScaledVector(up, -vn)
        const lift = st.throttle * MAIN * (boost ? BOOST : 1) * Math.max(0, N.dot(up))
        if (lift <= gk * 1.02) {
          st.landed = true
          st.v.multiplyScalar(Math.exp(-h * 6))
        }
      } else if (alt > 0.25) st.landed = false
      if (st.landed) {
        // upright on its legs, keeping its heading
        t.q2.setFromUnitVectors(N, up).multiply(st.q)
        st.q.slerp(t.q2, 1 - Math.exp(-h * 4))
        st.w.multiplyScalar(Math.exp(-h * 8))
        // lifting off: the engine has to beat the weight
        if (st.throttle * MAIN * (boost ? BOOST : 1) > gk * 1.05) st.landed = false
        else if (st.v.lengthSq() < 0.01) st.v.set(0, 0, 0)
      }
    }
    // the model, and its flame
    const g = group.current
    if (g) {
      g.position.copy(st.p)
      g.quaternion.copy(st.q)
    }
    const fk = st.throttle * (boost ? 1.35 : 1)
    flame.core.material.uniforms.uK.value = fk
    flame.plume.material.uniforms.uK.value = fk * 0.8
    flame.core.material.uniforms.uT.value = clock.elapsedTime
    flame.plume.material.uniforms.uT.value = clock.elapsedTime
    const flick = 0.9 + 0.1 * Math.sin(clock.elapsedTime * 47)
    flame.core.scale.set(1, (0.4 + fk) * flick, 1)
    flame.plume.scale.set(1 + fk * 0.2, (0.3 + fk * 1.4) * flick, 1 + fk * 0.2)
    flame.g.visible = fk > 0.01
    flame.light.intensity = fk * 60
    // readings
    const up = t.up.copy(st.p).sub(CENTRE).normalize()
    fly.speed = st.v.length()
    fly.climb = st.v.dot(up)
    fly.alt = Math.max(0, altitude(st.p, 1))
    fly.throttle = st.throttle
    fly.boost = boost
    fly.landed = st.landed
    fly.dist = fly.anchor ? fly.anchor.distanceTo(st.p) : 0
    fly.roverDist = rover.current.ready ? rover.current.position.distanceTo(st.p) : 1e9

    if (!on) return
    // ── the camera: a chase above and behind, steady, leaning into the turns; flown over from where it was ──
    const N = t.n.set(0, 1, 0).applyQuaternion(st.q)
    const T = t.c.set(0, 0, -1).applyQuaternion(st.q) // the rocket's "top" (the side away from its ladder)
    const centre = t.top.copy(st.p).addScaledVector(N, 7)
    // offset: behind the tail and above, more behind as it goes faster; smoothed in the rocket's frame (no lag at speed)
    // (and lifted along the local vertical, so the moon stays in the picture: level with the rocket as it climbs
    // straight up, above and behind as it flies over the ground)
    const U = t.up.copy(st.p).sub(CENTRE).normalize()
    const back = (st.landed ? 3 : 10) + Math.min(14, fly.speed * 0.06)
    t.a.copy(T).multiplyScalar(16).addScaledVector(N, -back).addScaledVector(U, 6 + 0.5 * back)
    st.off.lerp(t.a, 1 - Math.exp(-rawDt * 3.5))
    // (up is the moon's up, wherever the rocket points: the horizon stays level, as a chase camera keeps it)
    st.up.lerp(U, 1 - Math.exp(-rawDt * 3)).normalize()
    camera.position.copy(centre).add(st.off)
    keepAbove(camera.position, 2.5)
    const lookAt = t.a.copy(centre).addScaledVector(N, st.landed ? 0 : 3).add(t.b.copy(st.v).multiplyScalar(0.05).clampLength(0, 4))
    camera.up.copy(st.up)
    camera.lookAt(lookAt)
    const cam = camera as THREE.PerspectiveCamera
    const fov = 60 + Math.min(14, fly.speed * 0.04) + (boost && st.throttle > 0.5 ? 4 : 0)
    st.fov += (fov - st.fov) * (1 - Math.exp(-rawDt * 3))
    if (Math.abs(cam.fov - st.fov) > 0.01) {
      cam.fov = st.fov
      cam.updateProjectionMatrix()
    }
    // flown over from where the camera was (the rover, anywhere on the moon): one move, round the moon
    if (st.cam && st.cam.u < 1) {
      st.cam.u = Math.min(1, st.cam.u + rawDt / 2.2)
      const u = st.cam.u
      const e = u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2
      const f0 = t.b.copy(st.cam.p).sub(CENTRE)
      const f1 = t.c.copy(camera.position).sub(CENTRE)
      const r0 = f0.length(),
        r1 = f1.length()
      // (an arc over the ground between: up and over, not through the hills)
      const arc = Math.sin(Math.PI * e) * Math.min(60, f0.angleTo(f1) * PLANET_R * 0.35)
      f0.normalize()
      t.q2.setFromUnitVectors(f0, f1.normalize())
      t.c.copy(f0).applyQuaternion(t.q.identity().slerp(t.q2, e))
      camera.position.copy(CENTRE).addScaledVector(t.c, THREE.MathUtils.lerp(r0, r1, e) + arc)
      t.q.copy(camera.quaternion)
      camera.quaternion.copy(st.cam.q).slerp(t.q, e)
    }
    camera.updateMatrixWorld()
  }, -1)

  return (
    <group ref={group}>
      <primitive object={model} />
    </group>
  )
}
