import { useEffect, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { REVEAL_DURATION, revealAt, revealProgress, revealUniforms } from './reveal'
import { useReveal } from '../../stores/reveal'
import { controls } from '../../systems/input/controls'
import { pipeline } from '../../app/pipelineState'
import type { RoverPose } from '../rover/RoverVehicle'

/**
 * Runs the opening (reveal.ts) once the loader hands over: drives the shared uniforms along the
 * timeline, holds the driving controls until it's over, and lets any key or click skip it. With
 * reduced motion requested, it's skipped outright.
 */
export function RevealDirector({ pose }: { pose: React.RefObject<RoverPose> }) {
  const stage = useReveal((s) => s.stage)
  const setStage = useReveal((s) => s.setStage)
  const start = useRef(-1)
  const skip = useRef(false)
  const compiled = useRef(false)
  const { gl, scene, camera } = useThree()

  useEffect(() => {
    controls.setLock('reveal', stage !== 'done')
    if (stage !== 'reveal') return
    if (typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches) skip.current = true
    const onSkip = () => void (skip.current = true)
    addEventListener('keydown', onSkip)
    addEventListener('pointerdown', onSkip)
    return () => {
      removeEventListener('keydown', onSkip)
      removeEventListener('pointerdown', onSkip)
    }
  }, [stage])

  useFrame(({ clock }) => {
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
    let t = 0
    if (stage === 'reveal') {
      if (start.current < 0) start.current = clock.elapsedTime
      t = skip.current ? REVEAL_DURATION : clock.elapsedTime - start.current
    }
    const r = revealAt(t)
    u.uRevealOn.value = 1
    u.uRevealR.value = r.R
    u.uRevealRoverH.value = r.roverH
    u.uRevealTint.value = r.tint
    u.uRevealSky.value = r.sky
    u.uRevealShadow.value = r.shadow
    revealProgress.camera = r.camera
    revealProgress.active = stage === 'reveal'
    if (r.done) {
      // Hand over: the world as it is, the reveal switched off in every shader.
      u.uRevealOn.value = 0
      u.uRevealSky.value = 1
      u.uRevealShadow.value = 1
      u.uRevealTint.value = 0
      revealProgress.active = false
      setStage('done')
    }
  })
  return null
}
