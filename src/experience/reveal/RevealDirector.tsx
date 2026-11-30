import { useEffect, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { revealProgress, revealUniforms } from './reveal'
import { useReveal } from '../../stores/reveal'
import { controls } from '../../systems/input/controls'
import { pipeline } from '../../app/pipelineState'
import { orbit } from '../../stores/orbit'
import type { RoverPose } from '../rover/RoverVehicle'

/**
 * The opening's hand-over: compiles every shader behind the loader, holds the driving controls until the world is
 * handed over, and keeps the world shown whole (the holographic rebuild of reveal.ts is retired: the opening is one
 * shot from orbit, camera/CameraShot.tsx).
 */
export function RevealDirector({ pose }: { pose: React.RefObject<RoverPose> }) {
  const stage = useReveal((s) => s.stage)
  const setStage = useReveal((s) => s.setStage)
  const compiled = useRef(false)
  const lastPass = useRef(0)
  const { gl, scene, camera } = useThree()

  useEffect(() => {
    controls.setLock('reveal', stage !== 'done')
  }, [stage])
  // (and while the launch page is up, back in orbit: no driving from there)
  const started = useReveal((s) => s.started)
  useEffect(() => {
    controls.setLock('orbit', !started)
  }, [started])

  useFrame(() => {
    const u = revealUniforms
    const p = pose.current
    if (p.ready) u.uRevealOrigin.value.copy(p.position)
    // Behind the loader, compile every shader the scene can use (whatever is in view or not), so none compiles
    // the first time it's seen — on Direct3D each took 0.1–0.8 s (up to seconds on a busy machine).
    // In the background (KHR_parallel_shader_compile, compileAsync): the world isn't drawn meanwhile
    // (camera/OrbitCull.tsx leaves it out until a pass has finished), so nothing waits on a program still being made
    // and the launch page stays live. (Compiled outright, the page froze for 10–25 s.) Again every few seconds
    // until the start, for what has been added since (stations, crews, machines).
    // (into the render pipeline's buffer: drawing off-screen uses different shader variants)
    const now = performance.now()
    // (and straight away when the camera is about to show the world: `orbit.passWanted`)
    // (the first pass whatever happens — started already, it's what lets the opening finish — the others only
    // while the launch page is up)
    const before = !useReveal.getState().started
    const due = !compiled.current || (before && (orbit.passWanted > orbit.passDone || (orbit.k < 0.3 && now - lastPass.current > 3000)))
    if (p.ready && !orbit.compiling && due) {
      lastPass.current = now
      orbit.compiling = true
      gl.setRenderTarget(pipeline.rt)
      const done = gl.compileAsync(scene, camera)
      gl.setRenderTarget(null)
      void done.then(() => {
        orbit.compiling = false
        orbit.passDone = now
        if (!compiled.current) {
          compiled.current = true
          useReveal.getState().setCompiled()
        }
      })
    }
    if (stage === 'done') return
    // The opening is one shot from orbit (camera/CameraShot.tsx): the world is seen whole, as it is, from the first
    // frame; the dive down is the reveal — no holographic rebuild, and nothing hidden while it loads.
    u.uRevealOn.value = 0
    u.uRevealSky.value = 1
    u.uRevealShadow.value = 1
    u.uRevealTint.value = 0
    revealProgress.active = false
    revealProgress.camera = 1
    if (stage === 'reveal') setStage('done')
  })
  return null
}
