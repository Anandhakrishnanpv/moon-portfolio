import { Suspense, useEffect, useRef, useState, type ReactNode } from 'react'
import { useThree } from '@react-three/fiber'
import type * as THREE from 'three'
import { useReveal } from '../stores/reveal'
import { pipeline } from '../app/pipelineState'

/**
 * Parts of the world nobody sees before landing (the NPC rovers, the astronaut on foot): mounted a moment after
 * the game has started and the reveal is done, in their own Suspense, so their downloads are off the first load
 * and never hold the rest of the world back.
 *
 * Once loaded, they're kept hidden while their shaders compile in the background (compileAsync, with the render
 * pipeline's buffer bound: that's the variant drawn), and shown only when ready. Drawn straight away, the first
 * frame compiled them on the spot and froze the game for 7–10 s (Direct3D compiles slowly). Their textures too
 * go to the graphics card before they're shown, two a frame (initTexture): all at once, on their first frame,
 * they froze it for 1–3 s.
 */
export function Later({ children, delay = 2500 }: { children: ReactNode; delay?: number }) {
  const ready = useReveal((s) => s.started && s.stage === 'done')
  const [on, setOn] = useState(false)
  useEffect(() => {
    if (!ready || on) return
    const id = setTimeout(() => setOn(true), delay)
    return () => clearTimeout(id)
  }, [ready, on, delay])
  return on ? (
    <Suspense fallback={null}>
      <CompiledFirst>{children}</CompiledFirst>
    </Suspense>
  ) : null
}

/** Shows its children only once their programs are compiled (it mounts when they've loaded: Suspense). */
function CompiledFirst({ children }: { children: ReactNode }) {
  const group = useRef<THREE.Group>(null)
  const { gl, camera, scene } = useThree()
  useEffect(() => {
    const g = group.current
    if (!g) return
    let live = true
    // (compile walks only what's visible: shown for the call, which gathers the materials there and then)
    g.visible = true
    const prev = gl.getRenderTarget()
    if (pipeline.rt) gl.setRenderTarget(pipeline.rt)
    const done = gl.compileAsync(g, camera, scene)
    gl.setRenderTarget(prev)
    g.visible = false
    void done.then(() => {
      if (!live || !group.current) return
      // their textures, a couple a frame, then shown
      const tex = new Set<THREE.Texture>()
      group.current.traverse((o) => {
        const m = (o as THREE.Mesh).material
        for (const mat of Array.isArray(m) ? m : m ? [m] : [])
          for (const v of Object.values(mat)) if (v && (v as THREE.Texture).isTexture) tex.add(v as THREE.Texture)
      })
      const list = [...tex]
      const step = () => {
        if (!live || !group.current) return
        for (let i = 0; i < 2 && list.length; i++) gl.initTexture(list.shift()!)
        if (list.length) requestAnimationFrame(step)
        else group.current.visible = true
      }
      requestAnimationFrame(step)
    })
    return () => {
      live = false
    }
  }, [gl, camera, scene])
  return (
    <group ref={group} visible={false}>
      {children}
    </group>
  )
}
