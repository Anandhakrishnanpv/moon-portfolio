import { useMemo } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { revealUniforms } from './reveal'

const COUNT = 600

/**
 * Sparks of the holographic scan: motes rising off the scan line as it climbs the rover, only while it
 * climbs. Placed in the rover's frame (metres); their whole motion is in the shader.
 */
export function RevealSparks() {
  const uniforms = useMemo(() => ({ uTime: { value: 0 }, uRevealRoverH: revealUniforms.uRevealRoverH, uRevealOn: revealUniforms.uRevealOn }), [])
  const geo = useMemo(() => {
    const seed = new Float32Array(COUNT * 3)
    for (let i = 0; i < COUNT; i++) seed.set([(Math.random() - 0.5) * 2.8, (Math.random() - 0.5) * 1.0, Math.random()], i * 3)
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(seed, 3))
    return g
  }, [])
  const mat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        uniforms,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        vertexShader: /* glsl */ `
uniform float uTime, uRevealRoverH, uRevealOn;
varying float vA;
void main() {
  float h = uRevealRoverH;
  float act = uRevealOn * smoothstep(-0.1, 0.05, h) * (1.0 - smoothstep(1.45, 1.7, h));
  float life = fract(uTime * 0.9 + position.z * 7.0);
  vec3 p = vec3(position.x, h + life * 0.45, position.y);
  vA = act * (1.0 - life) * step(0.01, act);
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * mv;
  gl_PointSize = clamp(60.0 / -mv.z, 1.5, 4.0) * step(0.001, vA);
}`,
        fragmentShader: /* glsl */ `
varying float vA;
void main() {
  float d = length(gl_PointCoord - 0.5);
  if (d > 0.5) discard;
  gl_FragColor = vec4(vec3(0.32, 0.82, 1.0) * vA * (1.0 - 2.0 * d), 1.0);
}`,
      }),
    [uniforms],
  )
  useFrame(({ clock }) => {
    uniforms.uTime.value = clock.elapsedTime
  })
  return <points geometry={geo} material={mat} frustumCulled={false} renderOrder={3} />
}
