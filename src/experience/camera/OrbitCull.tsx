import { useEffect } from 'react'
import { useThree } from '@react-three/fiber'
import type * as THREE from 'three'
import { orbit } from '../../stores/orbit'
import { useReveal } from '../../stores/reveal'

/**
 * From orbit only the sky, the globe and its rings are drawn (whatever carries `userData.orbitKeep`, and the lights):
 * the world below — a million and a half triangles, its stations' beams, the starship — is left out of each render
 * while the globe covers it whole (`orbit.culling`, camera/CameraShot.tsx), and put back straight after, so nothing
 * that sets what's visible ever sees it changed.
 *
 * And before the start, until every shader has compiled in the background (reveal/RevealDirector.tsx): a material
 * drawn while its program is still being made makes the page wait for it — 0.2–1.5 s each on Direct3D, the launch
 * page frozen for 10–25 s in all. Mounted with the canvas, before the world (parts of which come in over seconds).
 */
export function OrbitCull() {
  const scene = useThree((s) => s.scene)
  useEffect(() => {
    const list: THREE.Object3D[] = []
    const hid: THREE.Object3D[] = []
    let at = -1e9
    const keep = (o: THREE.Object3D) => o.userData.orbitKeep === true || (o as THREE.Light).isLight === true
    const holds = (o: THREE.Object3D) => {
      let f = false
      o.traverse((x) => void (f ||= keep(x)))
      return f
    }
    const walk = (o: THREE.Object3D) => {
      for (const ch of o.children) {
        if (keep(ch)) continue
        if (holds(ch)) walk(ch)
        else list.push(ch)
      }
    }
    const before = scene.onBeforeRender
    const after = scene.onAfterRender
    scene.onBeforeRender = (...a) => {
      before.apply(scene, a)
      const rv = useReveal.getState()
      // before the start, the world is out unless the camera shows it (after a fresh compile pass: CameraShot)
      const loading = !rv.started && !rv.compiled
      const out = rv.started ? orbit.culling : !orbit.showWorld
      if (!out) return
      // (the list made again every frame while loading — what's added meanwhile is left out too — else each second)
      const now = performance.now()
      if (loading) {
        // (nothing at all while loading — the sky's things too: the page covers it — only the lights stay, as the
        // programs were made for them)
        at = -1e9
        list.length = 0
        for (const ch of scene.children) if (!(ch as THREE.Light).isLight) list.push(ch)
      } else if (now - at > 1000) {
        at = now
        list.length = 0
        walk(scene)
      }
      for (const o of list)
        if (o.visible) {
          o.visible = false
          hid.push(o)
        }
    }
    scene.onAfterRender = (...a) => {
      for (const o of hid) o.visible = true
      hid.length = 0
      after.apply(scene, a)
    }
    return () => {
      scene.onBeforeRender = before
      scene.onAfterRender = after
    }
  }, [scene])
  return null
}
