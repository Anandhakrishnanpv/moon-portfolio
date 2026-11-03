import { useEffect, useMemo, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { OrbitControls } from '@react-three/drei'
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib'
import * as THREE from 'three'
import { EARTH_DIR } from '../world/constants'
import { heightAt } from '../terrain/heightfield'
import { revealProgress } from '../reveal/reveal'
import { useAutodrive } from '../../systems/autodrive/autopilot'
import { mouse } from '../../systems/input/mouse'
import { controls as input, pollGamepad } from '../../systems/input/controls'
import { Director, useCinematic } from './cinematic'
import type { RoverPose } from '../rover/RoverVehicle'

const FOCUS_HEIGHT = 0.9 // m above the rover's origin: the middle of the rover
const CHASE_AFTER = 1.6 // s without orbiting before the camera swings back behind a moving rover

/**
 * The camera: an orbit around the rover that travels with it. It opens on the milestone shot (low beside
 * the rover, looking toward Earth). The mouse orbits and zooms at any time; once the rover is moving
 * and the mouse has been left alone, the camera eases round behind it, like a chase camera.
 */
export function CameraRig({ pose }: { pose: React.RefObject<RoverPose> }) {
  const controls = useRef<OrbitControlsImpl>(null)
  const { camera } = useThree()
  const state = useRef({
    placed: false,
    last: new THREE.Vector3(),
    idle: 99,
    dragging: false,
    frozen: false,
    side: 0,
    gta: false,
    wasCine: false,
    yaw: 0,
    pitch: 0,
    shot: new THREE.Vector3(),
    aim: new THREE.Vector3(),
  })
  const director = useMemo(() => new Director(), [])
  // R (or View on a gamepad): the cinematic camera on and off.
  useEffect(
    () =>
      input.onPress((a) => {
        if (a !== 'cinematic' || revealProgress.active) return
        useCinematic.getState().toggle()
        director.reset()
      }),
    [director],
  )
  const v = useMemo(() => ({ focus: new THREE.Vector3(), delta: new THREE.Vector3(), want: new THREE.Vector3(), off: new THREE.Vector3() }), [])

  // Dev-only handle for the headless QA scripts (scripts/qa/rig.js): place the camera exactly.
  useEffect(() => {
    if (!import.meta.env.DEV) return
    const w = window as unknown as { __cam?: unknown }
    w.__cam = {
      // `frozen`: stay put instead of travelling with the rover (to watch it drive by).
      set: (p: [number, number, number], t: [number, number, number], frozen = false) => {
        camera.position.set(...p)
        if (controls.current) {
          controls.current.maxPolarAngle = frozen ? Math.PI * 0.98 : Math.PI * 0.62 // posed: free to look up
          controls.current.target.set(...t)
        }
        state.current.idle = -1e9 // no chase while posed
        state.current.frozen = frozen
      },
      fov: (f: number) => {
        const c = camera as THREE.PerspectiveCamera
        c.fov = f
        c.updateProjectionMatrix()
      },
    }
    return () => void delete w.__cam
  }, [camera])

  useEffect(() => {
    const c = controls.current
    if (!c) return
    const start = () => {
      state.current.dragging = true
      state.current.idle = 0
    }
    const end = () => {
      state.current.dragging = false
    }
    c.addEventListener('start', start)
    c.addEventListener('end', end)
    return () => {
      c.removeEventListener('start', start)
      c.removeEventListener('end', end)
    }
  }, [])

  useFrame((_, dt) => {
    pollGamepad()
    const c = controls.current
    const p = pose.current
    if (!c) return
    const s = state.current
    v.focus.copy(p.position).y += FOCUS_HEIGHT
    if (!s.placed) {
      if (!p.ready) return // the rover isn't in the world yet
      // The milestone shot: low beside the rover, looking up toward Earth over it.
      const look = new THREE.Vector3(EARTH_DIR.x, 0, EARTH_DIR.z).normalize()
      camera.position
        .copy(v.focus)
        .addScaledVector(look, -6.2)
        .add(new THREE.Vector3(0, -0.35, 0))
        .addScaledVector(new THREE.Vector3(-look.z, 0, look.x), 1.6)
      c.target
        .copy(v.focus)
        .addScaledVector(look, 2)
        .add(new THREE.Vector3(0, 1.5, 0))
      s.last.copy(v.focus)
      s.shot.copy(camera.position).sub(v.focus) // the opening shot, relative to the rover
      s.aim.copy(c.target).sub(v.focus)
      s.placed = true
      c.update()
      return
    }
    // The opening (reveal/reveal.ts): a slow move in to the opening shot, starting closer, higher and a
    // quarter-turn round the rover, while it is scanned into being.
    if (revealProgress.active) {
      const k = revealProgress.camera
      const a1 = Math.atan2(s.shot.z, s.shot.x),
        r1 = Math.hypot(s.shot.x, s.shot.z)
      const a = a1 + 1.25 * (1 - k),
        r = r1 * (0.5 + 0.5 * k),
        h = s.shot.y + 1.6 * (1 - k)
      camera.position.set(v.focus.x + Math.cos(a) * r, v.focus.y + h, v.focus.z + Math.sin(a) * r)
      c.target
        .copy(v.focus)
        .addScaledVector(s.aim, k)
        .add(v.delta.set(0, 0.2 * (1 - k), 0))
      s.last.copy(v.focus)
      c.update()
      return
    }
    // The cinematic camera: the director has the camera; the orbit picks up from wherever it leaves it.
    if (useCinematic.getState().on) {
      c.enabled = false
      director.update(camera as THREE.PerspectiveCamera, p, v.focus, Math.min(dt, 0.1))
      c.target.copy(director.look)
      s.last.copy(v.focus)
      s.wasCine = true
      return
    }
    if (s.wasCine) {
      s.wasCine = false
      s.idle = 99 // swing back round behind the rover
      c.target.copy(v.focus)
    }
    // With the mouse captured: the third-person vehicle camera of a driving-and-shooting game. The mouse
    // looks around freely; leave it and, while moving, the view swings back behind the rover. Holding
    // aim (right button) pulls in over the shoulder with a tighter field of view, and stays where you
    // point it. (Autodrive keeps its side-on view unless you're aiming.)
    c.enabled = !mouse.locked
    // Gamepad right stick: look around (the orbit), like dragging the mouse.
    const look = input.look()
    if (!mouse.locked && (look.x || look.y)) {
      c.setAzimuthalAngle(c.getAzimuthalAngle() - look.x * dt * 2.4)
      c.setPolarAngle(THREE.MathUtils.clamp(c.getPolarAngle() + look.y * dt * 1.6, 0.2, Math.PI * 0.62))
      s.idle = 0
    }
    const cam = camera as THREE.PerspectiveCamera
    const aiming = mouse.locked && mouse.aim
    const fov = aiming ? 48 : 62
    if (Math.abs(cam.fov - fov) > 0.05) {
      cam.fov += (fov - cam.fov) * (1 - Math.exp(-dt * 10))
      cam.updateProjectionMatrix()
    }
    if (mouse.locked && (aiming || !useAutodrive.getState().on)) {
      if (!s.gta) {
        // Take over from wherever the camera is.
        v.off.copy(c.target).sub(camera.position).normalize()
        s.yaw = Math.atan2(-v.off.z, v.off.x)
        s.pitch = Math.asin(THREE.MathUtils.clamp(v.off.y, -0.99, 0.99))
        s.gta = true
      }
      const m = mouse.take()
      const sens = aiming ? 0.0013 : 0.0022
      s.yaw -= m.dx * sens
      s.pitch = THREE.MathUtils.clamp(s.pitch - m.dy * sens, -0.55, 1.2) // well up: fighters attack from above
      // Recentre behind the rover when the mouse has been still for a while and it's moving.
      if (!aiming && performance.now() - mouse.lastMove > 1500 && Math.abs(p.speed) > 1) {
        const behind = p.speed < 0 ? p.heading + Math.PI : p.heading
        const k = 1 - Math.exp(-dt * 1.6)
        s.yaw += Math.atan2(Math.sin(behind - s.yaw), Math.cos(behind - s.yaw)) * k
        s.pitch += (-0.12 - s.pitch) * k
      }
      const dist = aiming ? 4.2 : 7.5
      const shoulder = aiming ? 0.9 : 0
      const dx = Math.cos(s.pitch) * Math.cos(s.yaw),
        dy = Math.sin(s.pitch),
        dz = -Math.cos(s.pitch) * Math.sin(s.yaw)
      const pivotY = v.focus.y + 1.0
      v.want.set(v.focus.x - dx * dist + -dz * shoulder, pivotY - dy * dist + 0.6, v.focus.z - dz * dist + dx * shoulder)
      const floor = heightAt(v.want.x, v.want.z, 2) + 0.5
      if (v.want.y < floor) v.want.y = floor
      // Follow tightly (a car camera lags a touch; aiming is direct).
      camera.position.lerp(v.want, aiming ? 1 : 1 - Math.exp(-dt * 18))
      c.target.set(camera.position.x + dx * 30, camera.position.y + dy * 30, camera.position.z + dz * 30)
      camera.lookAt(c.target)
      s.last.copy(v.focus)
      s.idle = 0
      return
    }
    s.gta = false
    // Autodrive: the side-on view of a hill-climb game — level horizon, the rover crossing the screen left
    // to right, a little ahead of centre so you see the ground coming. Eased in and out.
    s.side += ((useAutodrive.getState().on && !s.frozen ? 1 : 0) - s.side) * (1 - Math.exp(-dt * 2.5))
    if (s.side > 0.001) {
      const h = p.heading
      const fx = Math.cos(h),
        fz = -Math.sin(h) // forward, on the ground
      const rx = -fz, // the rover's right: forward × up
        rz = fx
      // Camera on the rover's right, looking across it: screen-right is then the rover's forward.
      v.want.set(v.focus.x + rx * 11 + fx * 2.5, v.focus.y + 1.6, v.focus.z + rz * 11 + fz * 2.5)
      v.off.set(v.focus.x + fx * 2.5, v.focus.y + 0.3, v.focus.z + fz * 2.5)
      camera.position.lerp(v.want, s.side)
      c.target.lerp(v.off, s.side)
      s.last.copy(v.focus)
      s.idle = 0
      c.update()
      return
    }
    // Travel with the rover.
    v.delta.copy(v.focus).sub(s.last)
    if (!s.frozen) {
      camera.position.add(v.delta)
      c.target.add(v.delta)
    }
    s.last.copy(v.focus)
    // Chase: swing round behind the rover when it's moving and the mouse is idle.
    s.idle += dt
    if (!s.dragging && s.idle > CHASE_AFTER && Math.abs(p.speed) > 0.6) {
      const k = 1 - Math.exp(-dt * 1.2)
      const back = Math.sign(p.speed) // reversing: look from the front
      const dist = THREE.MathUtils.clamp(v.off.copy(camera.position).sub(v.focus).setY(0).length(), 6, 11)
      v.want
        .set(-Math.cos(p.heading) * back, 0, Math.sin(p.heading) * back)
        .multiplyScalar(dist)
        .add(v.focus)
      v.want.y = v.focus.y + 1.8
      camera.position.lerp(v.want, k)
      c.target.lerp(v.off.copy(v.focus).add(new THREE.Vector3(Math.cos(p.heading) * 3 * back, 0.4, -Math.sin(p.heading) * 3 * back)), k)
    }
    // Never under the ground.
    const floor = heightAt(camera.position.x, camera.position.z, 2) + 0.4
    if (camera.position.y < floor) camera.position.y = floor
    c.update()
  })
  return <OrbitControls ref={controls} makeDefault enableDamping dampingFactor={0.08} minDistance={1.5} maxDistance={400} maxPolarAngle={Math.PI * 0.62} />
}
