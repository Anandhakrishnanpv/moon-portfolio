import { useEffect, useMemo, useState } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { CENTRE } from '../world/planet'
import { network, RIBBON_ACROSS, RIBBON_HALF, RIBBON_STEP, LANE_OFFSET } from '../../systems/workers/network'

/**
 * The worker rovers' lanes on the ground (systems/workers/network.ts): the way between the stations worn by
 * their traffic — a band of compacted regolith a little darker than the ground either side, and in it a rut
 * each way, where their one wheel runs. It darkens the ground under it (a multiply), so it reads the same in
 * the sun and at night; drawn out to ~180 m from the camera and faded before that (beyond, the ground's
 * coarser levels of detail and these points part company). One mesh, one draw call; built once the lanes are
 * planned.
 */
function laneGeometry() {
  const A = RIBBON_ACROSS.length
  const pos: number[] = [],
    across: number[] = [],
    along: number[] = [],
    index: number[] = []
  const up = new THREE.Vector3(),
    p = new THREE.Vector3()
  for (const l of network.lanes) {
    const r = l.ribbon
    if (!r) continue
    const rows = r.length / (A * 3)
    const base = pos.length / 3
    for (let i = 0; i < rows; i++)
      for (let k = 0; k < A; k++) {
        p.fromArray(r, (i * A + k) * 3)
        up.copy(p).sub(CENTRE).normalize()
        p.addScaledVector(up, 0.04)
        pos.push(p.x, p.y, p.z)
        across.push(RIBBON_ACROSS[k])
        along.push(i * RIBBON_STEP)
      }
    for (let i = 0; i < rows - 1; i++)
      for (let k = 0; k < A - 1; k++) {
        const a = base + i * A + k,
          b = a + 1,
          c = a + A,
          d = c + 1
        index.push(a, b, c, b, d, c) // (facing up: right × forward)
      }
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('aAcross', new THREE.Float32BufferAttribute(across, 1))
  g.setAttribute('aAlong', new THREE.Float32BufferAttribute(along, 1))
  g.setIndex(index)
  g.computeBoundingSphere()
  return g
}

function laneMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: { uCam: { value: new THREE.Vector3() } },
    vertexShader: /* glsl */ `
#include <common>
#include <logdepthbuf_pars_vertex>
attribute float aAcross;
attribute float aAlong;
varying float vAcross;
varying float vAlong;
varying vec3 vWorld;
void main() {
  vAcross = aAcross;
  vAlong = aAlong;
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vWorld = wp.xyz;
  gl_Position = projectionMatrix * viewMatrix * wp;
  #include <logdepthbuf_vertex>
}`,
    fragmentShader: /* glsl */ `
#include <common>
#include <logdepthbuf_pars_fragment>
uniform vec3 uCam;
varying float vAcross;
varying float vAlong;
varying vec3 vWorld;
float lHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float lNoise(vec2 x) {
  vec2 i = floor(x), f = fract(x);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(lHash(i), lHash(i + vec2(1, 0)), f.x), mix(lHash(i + vec2(0, 1)), lHash(i + vec2(1, 1)), f.x), f.y);
}
void main() {
  #include <logdepthbuf_fragment>
  float x = vAcross * ${RIBBON_HALF.toFixed(2)};
  float n = lNoise(vec2(vAlong * 0.35, x * 0.8)) * 0.6 + lNoise(vec2(vAlong * 1.7, x * 3.0)) * 0.4;
  // the lane: compacted, a little darker, its edges ragged
  float band = (1.0 - smoothstep(${(RIBBON_HALF - 1.6).toFixed(2)}, ${RIBBON_HALF.toFixed(2)}, abs(x) + (n - 0.5) * 1.2)) * 0.075;
  // a rut each way, where the wheel runs: dark, its edges a touch lighter (the dust pushed up)
  float d = abs(abs(x) - ${LANE_OFFSET.toFixed(2)});
  float rut = (1.0 - smoothstep(0.10, 0.30, d)) * (0.17 + 0.08 * n);
  float lip = smoothstep(0.30, 0.42, d) * (1.0 - smoothstep(0.42, 0.6, d)) * 0.05;
  float dark = band * (0.7 + 0.5 * n) + rut - lip;
  float fade = 1.0 - smoothstep(110.0, 180.0, distance(vWorld, uCam));
  gl_FragColor = vec4(vec3(1.0 - dark * fade), 1.0);
}`,
    transparent: true,
    depthWrite: false,
    blending: THREE.CustomBlending,
    blendEquation: THREE.AddEquation,
    blendSrc: THREE.ZeroFactor,
    blendDst: THREE.SrcColorFactor,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  })
}

export function WorkerLanes() {
  const [ready, setReady] = useState(network.ready)
  useFrame(() => {
    if (!ready && network.ready) setReady(true)
  })
  return ready ? <Lanes /> : null
}

function Lanes() {
  const camera = useThree((s) => s.camera)
  const mesh = useMemo(() => {
    const m = new THREE.Mesh(laneGeometry(), laneMaterial())
    m.renderOrder = -1
    m.frustumCulled = false // (one mesh round the moon: its bounds take in nearly everything anyway)
    return m
  }, [])
  useEffect(
    () => () => {
      mesh.geometry.dispose()
      ;(mesh.material as THREE.Material).dispose()
    },
    [mesh],
  )
  useFrame(() => {
    ;(mesh.material as THREE.ShaderMaterial).uniforms.uCam.value.copy(camera.position)
  })
  return <primitive object={mesh} />
}
