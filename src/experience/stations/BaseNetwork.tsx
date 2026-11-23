import { useEffect, useMemo } from 'react'
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { CENTRE, groundPoint, PLANET_R } from '../world/planet'
import { COMMS_SITE, POWER_SITE, useBaseNet } from './baseNet'

/**
 * The base's networks, made visible (baseNet.ts): a power cable from the power station's distribution
 * cabinet to every other site's junction box, lying on the ground along the way (along the great circle,
 * following every rise and dip), with a marker post every 30 m; and every site's antenna turned to face
 * the comms hub's tower.
 */
/**
 * Faded out with distance (dithered away between ~30 and ~45 m): a 7 cm cable seen from afar breaks up
 * into a crawling dotted line across the moon, which read as a glitch.
 */
function fadeFar<T extends THREE.MeshStandardMaterial>(m: T, key: string) {
  m.onBeforeCompile = (sh) => {
    sh.fragmentShader = sh.fragmentShader.replace(
      '#include <clipping_planes_fragment>',
      `#include <clipping_planes_fragment>
float fd = length(vViewPosition);
float keep = 1.0 - smoothstep(30.0, 45.0, fd);
if (keep < fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453)) discard;`,
    )
  }
  m.customProgramCacheKey = () => 'basenet-fade-' + key
  return m
}

export function BaseNetwork() {
  const sites = useBaseNet((s) => s.sites)
  const ready = !!sites[POWER_SITE]?.port && !!sites[COMMS_SITE]?.hubTop && Object.keys(sites).length >= 7
  const built = useMemo(() => {
    if (!ready) return null
    const from = sites[POWER_SITE].port!
    const tubes: THREE.BufferGeometry[] = []
    const posts: THREE.BufferGeometry[] = []
    const dA = new THREE.Vector3(),
      dB = new THREE.Vector3(),
      q = new THREE.Quaternion()
    for (const [id, s] of Object.entries(sites)) {
      if (id === POWER_SITE || !s.port) continue
      dA.copy(from).sub(CENTRE).normalize()
      dB.copy(s.port).sub(CENTRE).normalize()
      const ang = dA.angleTo(dB)
      const n = Math.max(8, Math.ceil((ang * PLANET_R) / 1.0))
      q.setFromUnitVectors(dA, dB)
      const pts: THREE.Vector3[] = []
      for (let k = 0; k <= n; k++) {
        const u = k / n
        // (a gentle meander, as a cable laid by a rover does)
        const d = dA.clone().applyQuaternion(new THREE.Quaternion().slerp(q, u))
        const side = new THREE.Vector3().crossVectors(d, dB).normalize()
        d.addScaledVector(side, (Math.sin(u * 37 + id.length) * 0.6 * Math.sin(u * Math.PI)) / PLANET_R).normalize()
        const p = groundPoint(d.clone().multiplyScalar(PLANET_R).add(CENTRE))
        pts.push(p.addScaledVector(d, 0.035))
        if (k > 0 && k % 30 === 0 && k < n - 5) {
          const post = new THREE.CylinderGeometry(0.03, 0.03, 0.7, 6)
          post.translate(0, 0.35, 0)
          post.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d))
          post.translate(p.x, p.y, p.z)
          posts.push(post.toNonIndexed())
          post.dispose()
        }
      }
      // the last metres up into the junction box
      pts[pts.length - 1].copy(s.port)
      pts[0].copy(from)
      const curve = new THREE.CatmullRomCurve3(pts)
      tubes.push(new THREE.TubeGeometry(curve, n * 2, 0.035, 6))
    }
    const cable = mergeGeometries(tubes.map((t) => t.toNonIndexed()))!
    tubes.forEach((t) => t.dispose())
    const post = posts.length ? mergeGeometries(posts)! : null
    posts.forEach((p) => p.dispose())
    return { cable, post }
  }, [ready, sites])
  const mats = useMemo(
    () => ({
      cable: fadeFar(new THREE.MeshStandardMaterial({ color: 0x2a2c30, roughness: 0.75, metalness: 0.15 }), 'cable'),
      post: fadeFar(new THREE.MeshStandardMaterial({ color: 0xd9a531, roughness: 0.5, metalness: 0.1 }), 'post'),
    }),
    [],
  )
  useEffect(
    () => () => {
      built?.cable.dispose()
      built?.post?.dispose()
    },
    [built],
  )
  useEffect(() => () => Object.values(mats).forEach((m) => m.dispose()), [mats])
  // Every site's antenna turned to the comms hub's tower.
  useEffect(() => {
    if (!ready) return
    const top = sites[COMMS_SITE].hubTop!
    for (const [id, s] of Object.entries(sites)) {
      if (id === COMMS_SITE) continue
      for (const a of s.antennas) {
        a.parent?.updateWorldMatrix(true, false)
        a.lookAt(top)
      }
    }
  }, [ready, sites])
  // (before the cables are laid: their finishes in the scene anyway, shrunk to nothing, so their shaders
  // compile with the world behind the loader, not mid-drive — a 421 ms hitch in the play-test)
  if (!built)
    return (
      <group scale={1e-6} userData={{ noCollide: true }}>
        <mesh material={mats.cable}>
          <boxGeometry args={[1, 1, 1]} />
        </mesh>
        <mesh material={mats.post}>
          <boxGeometry args={[1, 1, 1]} />
        </mesh>
      </group>
    )
  return (
    <group name="base-network" userData={{ noCollide: true }}>
      <mesh geometry={built.cable} material={mats.cable} receiveShadow castShadow />
      {built.post && <mesh geometry={built.post} material={mats.post} castShadow />}
    </group>
  )
}
