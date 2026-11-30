import { useEffect, useMemo, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { CENTRE, PLANET_R } from '../world/planet'
import { useReveal } from '../../stores/reveal'
import { useTour } from '../../systems/tour/tour'
import { orbit } from '../../stores/orbit'
import { STATION_POS } from '../stations/stationPlace'
import type { RoverPose } from '../rover/RoverVehicle'

/**
 * One shot, never a cut (after CameraRig, which places the camera for whatever is going on):
 *  - before the visitor starts, the camera holds off in orbit — the whole little moon turning slowly on the right of
 *    the screen, rings of orbits round it — and scrolling (the launch page's `orbit.dive`) carries it down toward
 *    the landing site;
 *  - from there into the game or the page, and between the game and the page whenever they switch, the camera
 *    flies from where it was to where the rig wants it, over a couple of seconds: round the moon (its distance
 *    from the centre eased, its direction swung), never through it; the view turned smoothly the whole way.
 */
const V3 = THREE.Vector3
const R = PLANET_R
const FAR = R * 4.4 // the orbit's distance from the centre
const NEAR = R * 1.7 // where the scroll takes it before the dive
const DIVE_S = 3.4
const SWITCH_S = 2.2

export function CameraShot({ rover }: { rover: React.RefObject<RoverPose> }) {
  const { camera } = useThree()
  const st = useRef({ t: 0, from: null as null | { p: THREE.Vector3; q: THREE.Quaternion }, u: 1, dur: DIVE_S, mode: useTour.getState().mode, started: useReveal.getState().started })
  const v = useMemo(() => ({ a: new V3(), b: new V3(), c: new V3(), d: new V3(), m: new THREE.Matrix4(), q: new THREE.Quaternion(), site: new V3(), up: new V3(0, 1, 0) }), [])
  // where the opening dives to: the rover's landing site
  useEffect(() => {
    v.site.copy(rover.current.position).sub(CENTRE).normalize()
  }, [rover, v])
  // the rings: two orbits round the moon, tilted, each with a light going round it
  const rings = useMemo(() => {
    const g = new THREE.Group()
    const mat = new THREE.LineBasicMaterial({ color: 0xd8e4ff, transparent: true, opacity: 0.35, depthWrite: false, fog: false })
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
      const holder = new THREE.Group()
      holder.rotation.set(tilt, yaw, 0)
      holder.add(line)
      const dot = new THREE.Mesh(new THREE.SphereGeometry(R * 0.012, 10, 8), new THREE.MeshBasicMaterial({ color: 0xffd9a8, fog: false, transparent: true }))
      dot.userData.r = r
      holder.add(dot)
      dots.push(dot)
      g.add(holder)
    }
    g.position.copy(CENTRE)
    g.renderOrder = 5
    return { g, mat, dots }
  }, [])

  useFrame((_, rawDt) => {
    const dt = Math.min(rawDt, 0.1)
    const S = st.current
    S.t += dt
    const cam = camera as THREE.PerspectiveCamera
    const started = useReveal.getState().started
    const mode = useTour.getState().mode
    // ── before the start: in orbit ──
    if (!started) {
      orbit.ready = true
      const k = orbit.dive * orbit.dive * (3 - 2 * orbit.dive)
      const dist = THREE.MathUtils.lerp(FAR, NEAR, k)
      // the moon turns under a camera that drifts round it; the scroll swings it over the landing site
      const az = S.t * 0.035
      v.a.set(Math.cos(az) * 0.82, 0.38, Math.sin(az) * 0.82).normalize()
      v.a.lerp(v.site, k).normalize()
      cam.position.copy(CENTRE).addScaledVector(v.a, dist)
      // the moon sits to the right of the screen (the words have the left), coming to the middle as it dives
      v.b.copy(CENTRE).sub(cam.position).normalize()
      v.c.crossVectors(v.b, v.up).normalize()
      v.d.copy(CENTRE).addScaledVector(v.c, -R * 1.25 * (1 - k))
      cam.up.set(0, 1, 0)
      cam.lookAt(v.d)
      if (Math.abs(cam.fov - 38) > 0.01) {
        cam.fov = 38
        cam.updateProjectionMatrix()
      }
      rings.mat.opacity = 0.32 * (1 - k)
      rings.g.visible = true
      for (const d of rings.dots) {
        const r = d.userData.r as number
        const a = S.t * (0.25 / r)
        d.position.set(Math.cos(a) * r * R, 0, Math.sin(a) * r * R * (r > 1.8 ? 0.62 : 1))
      }
      // the stations on screen, for their labels
      const w = innerWidth,
        h = innerHeight
      cam.updateMatrixWorld()
      orbit.labels = STATION_POS.map((p) => {
        v.a.copy(p).sub(CENTRE).normalize()
        v.b.copy(cam.position).sub(p).normalize()
        const facing = v.a.dot(v.b) > 0.12
        v.c.copy(p).project(cam)
        return { x: (v.c.x * 0.5 + 0.5) * w, y: (0.5 - v.c.y * 0.5) * h, on: facing && Math.abs(v.c.x) < 1 && Math.abs(v.c.y) < 1 }
      })
      S.from = { p: cam.position.clone(), q: cam.quaternion.clone() }
      S.u = 0
      S.dur = DIVE_S
      S.started = false
      S.mode = mode
      return
    }
    // ── a switch between the game and the page: fly from where it was ──
    if (mode !== S.mode) {
      S.mode = mode
      S.from = { p: cam.position.clone(), q: cam.quaternion.clone() }
      S.u = 0
      S.dur = SWITCH_S
    }
    if (rings.g.visible) {
      rings.mat.opacity = Math.max(0, rings.mat.opacity - dt * 0.6)
      if (rings.mat.opacity <= 0) rings.g.visible = false
    }
    if (!S.from || S.u >= 1) return
    // (the rig has placed the camera where it wants it this frame: the shot carries it there from `from`)
    S.u = Math.min(1, S.u + dt / S.dur)
    const e = S.u < 0.5 ? 4 * S.u * S.u * S.u : 1 - Math.pow(-2 * S.u + 2, 3) / 2
    const toP = v.a.copy(cam.position)
    const toQ = v.q.copy(cam.quaternion)
    // round the moon: the direction from its centre swung, the distance eased (log), never through it
    const f0 = S.from.p.clone().sub(CENTRE)
    const f1 = toP.clone().sub(CENTRE)
    const r0 = f0.length(),
      r1 = f1.length()
    const dir = new THREE.Vector3().copy(f0).normalize()
    const qd = new THREE.Quaternion().setFromUnitVectors(dir, f1.clone().normalize())
    dir.applyQuaternion(new THREE.Quaternion().slerp(qd, e))
    const r = Math.exp(THREE.MathUtils.lerp(Math.log(r0), Math.log(r1), e))
    cam.position.copy(CENTRE).addScaledVector(dir, Math.max(r, R + 3))
    cam.quaternion.copy(S.from.q).slerp(toQ, e)
    cam.updateMatrixWorld()
    if (S.u >= 1) S.from = null
  })
  return <primitive object={rings.g} />
}
