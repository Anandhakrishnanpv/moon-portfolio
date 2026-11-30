import { useEffect, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { revealProgress, revealUniforms } from './reveal'
import { useReveal } from '../../stores/reveal'
import { controls } from '../../systems/input/controls'
import { pipeline } from '../../app/pipelineState'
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
  const { gl, scene, camera } = useThree()

  useEffect(() => {
    controls.setLock('reveal', stage !== 'done')
  }, [stage])

  useFrame(() => {
    const u = revealUniforms
    const p = pose.current
    if (p.ready) u.uRevealOrigin.value.copy(p.position)
    // Behind the loader, compile every shader the scene can use (whatever is in view or not), so none
    // compiles the first time it's seen — on Direct3D each took 0.1–0.8 s, a freeze mid-drive.
    // (Not compileAsync: Chrome answers its readiness polls through the GPU process, which is busy compiling,
    // so polling blocked the page for longer than compiling outright did — 17.7 s against ~7 s.)
    if (p.ready && !compiled.current && stage !== 'done') {
      compiled.current = true
      // (into the render pipeline's buffer: drawing off-screen uses different shader variants)
      gl.setRenderTarget(pipeline.rt)
      gl.compile(scene, camera)
      gl.setRenderTarget(null)
      useReveal.getState().setCompiled()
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
