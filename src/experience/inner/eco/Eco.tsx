import { useEffect, useMemo, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { cinema } from '../../world/cinema'
import { StaticColliders } from '../StaticColliders'
import { measure, overHorizon, skipWhenHidden } from '../horizon'
import { buildEco } from './build'
import { ecoU } from './materials'

/**
 * The hollow's ecosystem and geology: vegetation, water, rock formations, hanging roots, atmosphere
 * (docs/HOLLOW-MOON.md, section 07 of the directive; built in inner/eco/build.ts). Drawn only while the
 * player is in the hollow, and only the cells within reach of the camera (all of it for the first frames,
 * so its shaders compile behind the loader).
 *
 * The one quiet moment: stand a while on the Black Lake's shore and a ring spreads across the still water
 * from nowhere, and the lights far under it brighten, once, then settle.
 */
const FAR = 230
export function Eco() {
  const eco = useMemo(() => {
    const built = buildEco()
    const reach = built.cells.map((c) => measure(skipWhenHidden(c.group), 1.5))
    return { ...built, reach }
  }, [])
  const { gl, camera } = useThree()
  useEffect(() => {
    if (import.meta.env.DEV) (window as unknown as { __eco?: unknown }).__eco = eco
    return () => eco.dispose()
  }, [eco])
  const lake = useRef({ near: 0, next: 0 })
  const size = useMemo(() => new THREE.Vector2(), [])
  useFrame(({ clock }, dt) => {
    const t = clock.elapsedTime
    ecoU.uT.value = t
    const inside = cinema.inner > 0
    for (const [i, c] of eco.cells.entries()) {
      const r = eco.reach[i]
      const on = inside && camera.position.distanceTo(c.centre) - c.radius * 0.5 < FAR && !(r && overHorizon(camera.position, r))
      c.group.visible = on
    }
    if (!inside) return
    // points: size in pixels per metre at unit distance
    gl.getDrawingBufferSize(size)
    const pc = camera as THREE.PerspectiveCamera
    const scale = size.y / (2 * Math.tan(((pc.fov ?? 60) * Math.PI) / 360))
    for (const m of eco.points) m.uniforms.uScale.value = scale
    // the crown lamps breathe, slowly
    const br = 0.85 + 0.15 * Math.sin(t * 0.45)
    for (const l of eco.lamps) l.m.color.copy(l.base).multiplyScalar(br)
    // the lake
    const L = lake.current
    const u = eco.lake.u
    const d = camera.position.distanceTo(eco.lake.centre)
    L.near = d < 40 ? L.near + dt : 0
    if (L.near > 7 && t > L.next) {
      const ang = Math.random() * Math.PI * 2,
        r = 4 + Math.random() * 10
      u.uRip.value.set(Math.cos(ang) * r, Math.sin(ang) * r, t, 1)
      L.next = t + 70 + Math.random() * 60
    }
    const since = t - u.uRip.value.z
    u.uWake.value = since > 0 && since < 14 ? Math.sin(Math.min(1, since / 3) * Math.PI * 0.5) * Math.exp(-since * 0.25) * 1.2 : 0
  })
  return (
    <>
      {eco.cells.map((c, i) => (
        <primitive key={i} object={c.group} />
      ))}
      <StaticColliders hulls={eco.hulls} />
    </>
  )
}
