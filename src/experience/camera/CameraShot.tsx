import { useMemo, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { CENTRE, PLANET_R } from '../world/planet'
import { SUN_DIR } from '../world/constants'
import { useReveal } from '../../stores/reveal'
import { useTour } from '../../systems/tour/tour'
import { orbit } from '../../stores/orbit'
import { fly, useFlight } from '../../systems/flight/flight'
import { pipeline } from '../../app/pipelineState'
import { STATION_POS } from '../stations/stationPlace'
import { OrbitMoon, type Globe } from './OrbitMoon'
import { shadowWake } from '../world/Lighting'
const IDENT_Q = new THREE.Quaternion()
import type { RoverPose } from '../rover/RoverVehicle'

/**
 * One shot, never a cut (after CameraRig, which places the camera for whatever is going on):
 *  - before the visitor starts, the camera holds in orbit: the whole moon (OrbitMoon) on the right of the screen, lit
 *    from the left, turning slowly on its axis, rings of orbits round it. Scrolling (the launch page's `orbit.dive`,
 *    followed smoothly: `orbit.k`) carries the camera down one fixed path — the distance eased on a log scale, the
 *    direction swung from the orbit's view over the landing site, the moon brought from the right to the middle, the
 *    view turned from the globe to the ground ahead of the rover — and the globe dissolves into the real ground;
 *  - from there into the game or the page, and between the game and the page whenever they switch, the camera flies
 *    from where it was to where the rig wants it: round the moon (its distance from the centre eased, its direction
 *    swung), never through it; the view turned smoothly the whole way.
 */
const V3 = THREE.Vector3
const R = PLANET_R
const FAR = R * 5.6 // the orbit's distance from the centre (the whole moon in view, space round it)
const NEAR = R * 1.34 // where the scroll ends: ~65 m over the landing site, behind the rover
const SPIN = 0.028 // the globe's turn, rad/s (a turn in ~4 min)
const SWITCH_S = 2.2
/** Asked for less motion (the system setting): the camera's long flights go ~5× quicker, near cuts. */
const RM = typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches ? 5 : 1
const sstep = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}
const wrapPi = (a: number) => a - Math.PI * 2 * Math.floor((a + Math.PI) / (Math.PI * 2))

export function CameraShot({ rover }: { rover: React.RefObject<RoverPose> }) {
  const { camera, gl } = useThree()
  const st = useRef({ shown: false, wasStarted: false, back: null as null | { p: THREE.Vector3; q: THREE.Quaternion }, backU: 1, wanted: false, askedAt: 0, warm: 0, t: 0, spin: 0.6, from: null as null | { p: THREE.Vector3; q: THREE.Quaternion }, u: 1, dur: 2.6, mode: useTour.getState().mode })
  const v = useMemo(
    () => ({
      a: new V3(),
      b: new V3(),
      c: new V3(),
      site: new V3(),
      sun: SUN_DIR.clone().normalize(),
      d0: new V3(),
      dn: new V3(),
      up0: new V3(),
      right0: new V3(),
      dir: new V3(),
      tgt: new V3(),
      up: new V3(),
      q: new THREE.Quaternion(),
      q2: new THREE.Quaternion(),
      q3: new THREE.Quaternion(),
      spinQ: new THREE.Quaternion(),
      m: new THREE.Matrix4(),
    }),
    [],
  )
  const globe = useRef<Globe>(null)
  // the rings: orbits round the moon, tilted, each with a light going round it
  const rings = useMemo(() => {
    const g = new THREE.Group()
    const mat = new THREE.LineBasicMaterial({ color: 0xd8e4ff, transparent: true, opacity: 0.3, depthWrite: false, fog: false })
    const dots: THREE.Mesh[] = []
    for (const [r, tilt, yaw] of [
      [1.32, 0.42, 0.3],
      [1.55, -0.28, 1.9],
      [1.9, 0.12, 4.1],
    ] as const) {
      const pts: THREE.Vector3[] = []
      for (let i = 0; i <= 256; i++) {
        const a = (i / 256) * Math.PI * 2
        pts.push(new V3(Math.cos(a) * r * R, 0, Math.sin(a) * r * R * (r > 1.8 ? 0.62 : 1)))
      }
      const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), mat)
      line.renderOrder = 960
      const holder = new THREE.Group()
      holder.rotation.set(tilt, yaw, 0)
      holder.add(line)
      const dot = new THREE.Mesh(new THREE.SphereGeometry(R * 0.012, 10, 8), new THREE.MeshBasicMaterial({ color: 0xffd9a8, fog: false, transparent: true }))
      dot.userData.r = r
      dot.renderOrder = 960
      holder.add(dot)
      dots.push(dot)
      g.add(holder)
    }
    g.position.copy(CENTRE)
    g.userData.orbitKeep = true
    return { g, mat, dots }
  }, [])

  // The path's fixed ends, from where the rover stands: the orbit's view (between the landing site and the Sun, so
  // the moon is gibbous, the terminator on its left, the site in view) and the last view over the site.
  const framed = useRef(false)
  const frame = () => {
    const p = rover.current
    v.site.copy(p.position).sub(CENTRE).normalize()
    v.q.setFromUnitVectors(v.site, v.sun)
    v.d0.copy(v.site).applyQuaternion(v.q2.identity().slerp(v.q, 0.5)).normalize()
    // the screen's axes in orbit: the Sun to the right (the night side toward the words), a little above
    const f = v.a.copy(v.d0).negate()
    v.right0.copy(v.sun).addScaledVector(f, -f.dot(v.sun)).normalize().negate()
    v.up0.crossVectors(v.right0, f).normalize()
    const tilt = 0.32
    v.b.copy(v.right0).multiplyScalar(Math.cos(tilt)).addScaledVector(v.up0, Math.sin(tilt))
    v.up0.multiplyScalar(Math.cos(tilt)).addScaledVector(v.right0, -Math.sin(tilt)).normalize()
    v.right0.copy(v.b).normalize()
    // the end: over the site, a little behind the rover
    const fwd = p.forward.lengthSq() > 0.5 ? p.forward : v.c.set(1, 0, 0)
    v.dn.copy(v.site).multiplyScalar(Math.cos(0.3)).addScaledVector(fwd, -Math.sin(0.3)).normalize()
    framed.current = p.ready
  }

  // From a pose to where the camera has been put this frame, `e` of the way: round the moon (the direction from its
  // centre swung, the distance eased on a log scale, never through it), the view turned smoothly.
  const glide = (cam: THREE.Camera, p: THREE.Vector3, q: THREE.Quaternion, e: number) => {
    const toQ = v.q.copy(cam.quaternion)
    const f0 = v.a.copy(p).sub(CENTRE)
    const f1 = v.b.copy(cam.position).sub(CENTRE)
    const r0 = f0.length(),
      r1 = f1.length()
    f0.normalize()
    v.q2.setFromUnitVectors(f0, f1.normalize())
    v.dir.copy(f0).applyQuaternion(v.q3.identity().slerp(v.q2, e))
    const r = Math.exp(THREE.MathUtils.lerp(Math.log(r0), Math.log(r1), e))
    cam.position.copy(CENTRE).addScaledVector(v.dir, Math.max(r, R + 3))
    cam.quaternion.copy(q).slerp(toQ, e)
    cam.updateMatrixWorld()
  }

  useFrame((_, rawDt) => {
    const dt = Math.min(rawDt, 0.1)
    const S = st.current
    S.t += dt
    const cam = camera as THREE.PerspectiveCamera
    const started = useReveal.getState().started
    const mode = useTour.getState().mode
    // ── before the start: in orbit ──
    if (!started) {
      if (!framed.current) frame()
      // back from the game: the camera glides from where it is up into the orbit's path, which climbs back out
      if (S.wasStarted) {
        S.wasStarted = false
        S.back = { p: cam.position.clone(), q: cam.quaternion.clone() }
        S.backU = 0
        orbit.k = 1
        orbit.dive = 1
        orbit.rise = true // (climbing back out on its own, as the dive came down)
        S.wanted = true // (the world is in view, its programs made: shown without waiting on a pass)
        S.askedAt = 0
        framed.current = false
        frame()
      }
      orbit.globe = 1
      // (the world drawn whole a few times first, behind the loader — its buffers sent to the GPU then, not in the
      // middle of the dive — and only then left out while the globe covers it)
      const compiled = useReveal.getState().compiled
      if (orbit.showWorld && S.warm < 8) S.warm++
      orbit.ready = orbit.baked && S.warm >= 8
      if (orbit.auto) orbit.dive = Math.min(1, orbit.dive + dt * 0.42 * RM)
      if (orbit.rise) {
        orbit.dive = Math.max(0, orbit.dive - dt * 0.38 * RM)
        if (orbit.dive <= 0) orbit.rise = false
      }
      orbit.k += (orbit.dive - orbit.k) * (1 - Math.exp(-dt * 2.6 * RM))
      if (Math.abs(orbit.dive - orbit.k) < 0.0005) orbit.k = orbit.dive
      const k = orbit.k
      if (orbit.dive >= 1 && k > 0.985) orbit.landed = true
      const ek = k * k * k * (k * (k * 6 - 15) + 10) // (smootherstep)
      // the globe turns while the camera holds; the turn unwinds as it comes down (the site comes round to meet it)
      S.spin = wrapPi(S.spin + dt * SPIN * (1 - sstep(0, 0.04, k)))
      const spin = S.spin * (1 - sstep(0, 0.6, k))
      v.spinQ.setFromAxisAngle(v.up0, spin)
      globe.current?.spin(v.spinQ)
      // the direction: from the orbit's view (swaying a breath, leaning with the pointer) to the last view
      const free = 1 - sstep(0, 0.5, k)
      const sway = (0.05 * Math.sin(S.t * 0.13) + orbit.px * 0.06) * free
      const nod = (0.03 * Math.sin(S.t * 0.09 + 1.3) - orbit.py * 0.04) * free
      v.dir.copy(v.d0).applyAxisAngle(v.up0, sway).applyAxisAngle(v.right0, nod)
      v.q.setFromUnitVectors(v.dir, v.dn)
      v.dir.applyQuaternion(v.q2.identity().slerp(v.q, ek)).normalize()
      const dist = Math.exp(THREE.MathUtils.lerp(Math.log(FAR), Math.log(NEAR), ek))
      cam.position.copy(CENTRE).addScaledVector(v.dir, dist)
      // what it looks at: a point left of the centre (the moon on the right, the words on the left), then the site
      // (portrait — a phone held upright: the moon centred in the upper half, over the words below)
      const portrait = (cam as THREE.PerspectiveCamera).aspect < 0.85
      if (portrait) v.tgt.copy(CENTRE).addScaledVector(v.up0, -R * 1.15 * (1 - sstep(0, 0.55, k)))
      else v.tgt.copy(CENTRE).addScaledVector(v.right0, -R * 1.9 * (1 - sstep(0, 0.55, k)))
      v.tgt.lerp(rover.current.position, sstep(0.3, 1, k))
      // which way is up: the orbit's, then the rover's heading (the ground ahead at the top of the screen)
      v.up.copy(v.up0).lerp(rover.current.forward, sstep(0.35, 1, k)).normalize()
      cam.up.copy(v.up)
      cam.lookAt(v.tgt)
      cam.up.set(0, 1, 0)
      // (portrait: the field of view widened so the whole moon fits across the narrow screen — the same ~32° across
      // as the landscape view has)
      const pc = cam as THREE.PerspectiveCamera
      const across = pc.aspect < 1 ? (2 * Math.atan(Math.tan((32 * Math.PI) / 360) / pc.aspect) * 180) / Math.PI : 34
      const fov = THREE.MathUtils.lerp(Math.min(78, Math.max(34, across)), 50, sstep(0.4, 1, k))
      if (Math.abs(cam.fov - fov) > 0.01) {
        cam.fov = fov
        cam.updateProjectionMatrix()
      }
      rings.mat.opacity = 0.28 * (1 - sstep(0, 0.4, k))
      // (the orbit lines round the moon: off, the owner's call)
      rings.g.visible = false
      for (const d of rings.dots) {
        const r = d.userData.r as number
        const a = S.t * (0.25 / r)
        d.position.set(Math.cos(a) * r * R, 0, Math.sin(a) * r * R * (r > 1.8 ? 0.62 : 1))
        ;(d.material as THREE.MeshBasicMaterial).opacity = rings.mat.opacity / 0.28
      }
      // the stations on screen, turned with the globe, for their labels
      const w = innerWidth,
        h = innerHeight
      cam.updateMatrixWorld()
      orbit.labels = STATION_POS.map((p) => {
        v.a.copy(p).sub(CENTRE).applyQuaternion(v.spinQ)
        v.c.copy(v.a).add(CENTRE)
        v.a.normalize()
        v.b.copy(cam.position).sub(v.c).normalize()
        const facing = v.a.dot(v.b) > 0.15
        v.c.project(cam)
        return { x: (v.c.x * 0.5 + 0.5) * w, y: (0.5 - v.c.y * 0.5) * h, on: facing && Math.abs(v.c.x) < 1 && Math.abs(v.c.y) < 1 }
      })
      S.from = { p: cam.position.clone(), q: cam.quaternion.clone() }
      S.u = 0
      // (from the end of the dive, a short glide into the rig; from high in orbit, a longer flight)
      S.dur = THREE.MathUtils.lerp(4.2, 2.4, sstep(0.5, 1, k)) / RM
      S.mode = mode
      if (S.back) {
        S.backU = Math.min(1, S.backU + (dt * RM) / 2.2)
        const u = S.backU
        glide(cam, S.back.p, S.back.q, u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2)
        if (u >= 1) S.back = null
      }
      // The world is drawn only when it's to be seen — the warm-up frames (once the globe is made: the scene has
      // mostly come in by then), and low on the dive — and only once a compile pass begun after that moment has
      // finished: drawn with a program still being made, the page waits for it.
      const want = compiled && ((orbit.baked && S.warm < 8) || cam.position.distanceTo(CENTRE) - R <= R * 0.52)
      if (want && !S.wanted) {
        S.wanted = true
        S.askedAt = performance.now()
        orbit.passWanted = S.askedAt
      } else if (!want) S.wanted = false
      // (once the world has been shown on this descent it stays: a later background compile pass hiding it again
      // made the picture flick between the globe and the ground while scrolling)
      if (!want) S.shown = false
      const on = !(want && (S.shown || (orbit.passDone >= S.askedAt && !orbit.compiling)))
      if (!on) S.shown = true
      // (the shadow map, drawn while the world was left out, drawn again with it back)
      // (and moved to the rover first: drawn where it last was, the landing showed the ground unshadowed until the rover
      // stirred, then the low Sun's long shadows snapped in)
      if (orbit.culling && !on) {
        gl.shadowMap.needsUpdate = true
        shadowWake.frames = 30
      }
      orbit.culling = on
      orbit.showWorld = !on
      // (the whole world comes into view at once, from high up: fewer pixels until the camera has landed)
      if (!on && orbit.ready) pipeline.hold = 1.2
      globe.current?.seen(cam.position)
      return
    }
    S.wasStarted = true
    if (useFlight.getState().on) {
      // (the rocket has the camera; climbing, the round globe takes over from the ground: OrbitMoon.flight)
      globe.current?.spin(IDENT_Q)
      globe.current?.flight(cam.position)
      return
    }
    // back from the rocket: glide from its view to the rover's
    if (fly.glideFrom) {
      S.from = fly.glideFrom
      fly.glideFrom = null
      S.u = 0
      S.dur = 2.4 / RM
      S.mode = mode
    }
    if (orbit.culling) {
      gl.shadowMap.needsUpdate = true
      shadowWake.frames = 30
    }
    orbit.culling = false
    orbit.showWorld = true
    // once landed, the globe dissolves for good
    if (orbit.globe > 0) orbit.globe = Math.max(0, orbit.globe - dt * 0.7)
    // ── a switch between the game and the page: fly from where it was ──
    if (mode !== S.mode) {
      S.mode = mode
      S.from = { p: cam.position.clone(), q: cam.quaternion.clone() }
      S.u = 0
      S.dur = SWITCH_S / RM
    }
    if (rings.g.visible) {
      rings.mat.opacity = Math.max(0, rings.mat.opacity - dt * 0.6)
      if (rings.mat.opacity <= 0) rings.g.visible = false
    }
    if (!S.from || S.u >= 1) {
      globe.current?.seen(cam.position)
      return
    }
    if (orbit.globe > 0) pipeline.hold = 1.2
    // (the rig has placed the camera where it wants it this frame: the shot carries it there from `from`)
    S.u = Math.min(1, S.u + dt / S.dur)
    const e = S.u < 0.5 ? 4 * S.u * S.u * S.u : 1 - Math.pow(-2 * S.u + 2, 3) / 2
    glide(cam, S.from.p, S.from.q, e)
    globe.current?.seen(cam.position)
    if (S.u >= 1) S.from = null
  })
  return (
    <>
      <OrbitMoon ref={globe} />
      <primitive object={rings.g} />
    </>
  )
}
