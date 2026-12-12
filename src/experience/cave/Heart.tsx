import { useEffect, useMemo } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'

/**
 * The Heart of the moon, at its very centre (the Heart Hall's middle, 18 m over its floor): a sphere of
 * slow, folding light — the alien chartreuse, white-hot at its core — a soft halo round it, and two tilted
 * rings of broken rock turning about it, held up by nothing. What it is, is the story's last question
 * (docs/CAVES.md). One draw call each: the sphere, the halo, the rings (instanced).
 */
const AT: [number, number, number] = [0, 18, 0]
const RADIUS = 6

const coreVert = /* glsl */ `
varying vec3 vN;
varying vec3 vV;
varying vec3 vP;
void main() {
  vP = position;
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  vN = normalize(normalMatrix * normal);
  vV = normalize(-mv.xyz);
  gl_Position = projectionMatrix * mv;
}`
const coreFrag = /* glsl */ `
uniform float uTime;
varying vec3 vN;
varying vec3 vV;
varying vec3 vP;
float h(vec3 p) { return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
float n3(vec3 p) {
  vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(h(i), h(i + vec3(1,0,0)), f.x), mix(h(i + vec3(0,1,0)), h(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(h(i + vec3(0,0,1)), h(i + vec3(1,0,1)), f.x), mix(h(i + vec3(0,1,1)), h(i + vec3(1,1,1)), f.x), f.y), f.z);
}
void main() {
  vec3 p = vP * 0.45;
  float t = uTime * 0.18;
  float f = n3(p + vec3(t, -t * 0.7, t * 0.4)) * 0.6 + n3(p * 2.3 - vec3(t * 1.3)) * 0.4;
  float veins = smoothstep(0.42, 0.5, f) * (1.0 - smoothstep(0.5, 0.6, f));
  float rim = pow(1.0 - max(dot(vN, vV), 0.0), 2.2);
  float core = pow(max(dot(vN, vV), 0.0), 3.0);
  vec3 alien = vec3(0.75, 1.6, 0.28);
  vec3 col = alien * (0.35 + 0.9 * f) + vec3(1.1, 1.3, 0.9) * core * (0.7 + 0.3 * sin(uTime * 0.9)) + alien * 1.6 * veins + alien * 1.2 * rim;
  gl_FragColor = vec4(col, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`
const haloFrag = /* glsl */ `
uniform float uTime;
varying vec2 vUv;
void main() {
  float d = length(vUv - 0.5) * 2.0;
  float a = pow(max(0.0, 1.0 - d), 2.6) * (0.85 + 0.15 * sin(uTime * 0.9));
  gl_FragColor = vec4(vec3(0.75, 1.6, 0.28) * a * 0.9, a);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`

export function Heart() {
  const parts = useMemo(() => {
    const uniforms = { uTime: { value: 0 } }
    const core = new THREE.Mesh(
      new THREE.IcosahedronGeometry(RADIUS, 5),
      new THREE.ShaderMaterial({ uniforms, vertexShader: coreVert, fragmentShader: coreFrag }),
    )
    const halo = new THREE.Mesh(
      new THREE.PlaneGeometry(RADIUS * 4.5, RADIUS * 4.5),
      new THREE.ShaderMaterial({
        uniforms,
        vertexShader: `varying vec2 vUv; void main(){ vUv = uv; vec4 mv = modelViewMatrix * vec4(0.0,0.0,0.0,1.0); mv.xy += position.xy; gl_Position = projectionMatrix * mv; }`,
        fragmentShader: haloFrag,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }),
    )
    halo.frustumCulled = false
    // the rings: broken rock, turning
    const rock = new THREE.IcosahedronGeometry(1, 1)
    const rockMat = new THREE.MeshStandardMaterial({ color: 0x2a2826, roughness: 0.9, emissive: new THREE.Color(0.02, 0.045, 0.008) })
    const rings: THREE.InstancedMesh[] = []
    const m4 = new THREE.Matrix4(),
      q = new THREE.Quaternion(),
      e = new THREE.Euler()
    let s = 7
    const r = () => (s = (s * 16807) % 2147483647) / 2147483647
    for (const [radius, count, tilt] of [
      [13, 46, 0.35],
      [21, 64, -0.22],
    ] as const) {
      const im = new THREE.InstancedMesh(rock, rockMat, count)
      for (let i = 0; i < count; i++) {
        const a = (i / count) * Math.PI * 2 + r() * 0.1
        const rr = radius + (r() - 0.5) * 3
        const sc = 0.4 + r() * r() * 2.2
        m4.compose(
          new THREE.Vector3(Math.cos(a) * rr, (r() - 0.5) * 2.4, Math.sin(a) * rr),
          q.setFromEuler(e.set(r() * 6, r() * 6, r() * 6)),
          new THREE.Vector3(sc, sc * (0.6 + r() * 0.6), sc),
        )
        im.setMatrixAt(i, m4)
      }
      im.rotation.set(tilt, 0, tilt * 0.6)
      im.userData.noCollide = true
      rings.push(im)
    }
    return { uniforms, core, halo, rings, rock, rockMat }
  }, [])
  useEffect(
    () => () => {
      parts.core.geometry.dispose()
      ;(parts.core.material as THREE.Material).dispose()
      parts.halo.geometry.dispose()
      ;(parts.halo.material as THREE.Material).dispose()
      parts.rock.dispose()
      parts.rockMat.dispose()
    },
    [parts],
  )
  useFrame(({ clock }, dt) => {
    const t = clock.elapsedTime
    parts.uniforms.uTime.value = t
    parts.core.rotation.y = t * 0.05
    parts.rings[0].rotation.y += dt * 0.035
    parts.rings[1].rotation.y -= dt * 0.022
    parts.core.position.y = Math.sin(t * 0.3) * 0.4
  })
  return (
    <group position={AT} userData={{ noCollide: true }}>
      <primitive object={parts.core} />
      <primitive object={parts.halo} />
      {parts.rings.map((r, i) => (
        <primitive key={i} object={r} />
      ))}
    </group>
  )
}
