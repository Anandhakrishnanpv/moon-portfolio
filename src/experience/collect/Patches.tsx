import { useMemo } from 'react'
import { ANISO } from '../../app/gpu'
import { useFrame } from '@react-three/fiber'
import { callout } from '../../systems/callouts'
import * as THREE from 'three'
import { PATCHES } from '../../content/patches'
import { usePatches } from '../../systems/collect/patches'
import { sting } from '../../systems/audio/sting'
import { chartPoint, frameAt, frameQuaternion } from '../world/planet'
import type { RoverPose } from '../rover/RoverVehicle'

/**
 * The lost mission patches (content/patches.ts): round embroidered badges floating a metre over the
 * ground, turning slowly and bobbing, each with a faint column of light over it that shows only from
 * close by — drive or walk through one (within REACH m) to pick it up. All twelve as instances of one
 * mesh (the badge, both faces) and one of the light columns; a found one is scaled to nothing.
 */
const REACH = 2.8 // m
const glinted = new Set<number>() // (the patches whose glint has been called out)
const SIZE = 0.85 // m across

function badge() {
  const c = document.createElement('canvas')
  c.width = c.height = 256
  const g = c.getContext('2d')!
  const m = 128
  // Gold rim, navy field, the moon and a rover's track over it, a star.
  g.fillStyle = '#c99a3a'
  g.beginPath()
  g.arc(m, m, 126, 0, Math.PI * 2)
  g.fill()
  g.fillStyle = '#f3d27a'
  g.beginPath()
  g.arc(m, m, 118, 0, Math.PI * 2)
  g.fill()
  const field = g.createRadialGradient(m - 30, m - 40, 10, m, m, 112)
  field.addColorStop(0, '#24407a')
  field.addColorStop(1, '#0d1833')
  g.fillStyle = field
  g.beginPath()
  g.arc(m, m, 108, 0, Math.PI * 2)
  g.fill()
  g.fillStyle = '#d9dce3'
  g.beginPath()
  g.arc(m, m + 150, 150, Math.PI * 1.15, Math.PI * 1.85)
  g.fill()
  g.strokeStyle = '#8c919c'
  g.lineWidth = 4
  g.setLineDash([8, 6])
  g.beginPath()
  g.moveTo(60, 196)
  g.quadraticCurveTo(128, 150, 196, 190)
  g.stroke()
  g.setLineDash([])
  g.fillStyle = '#ffd27a'
  g.beginPath()
  for (let k = 0; k < 10; k++) {
    const a = -Math.PI / 2 + (k * Math.PI) / 5
    const r = k % 2 ? 16 : 38
    g.lineTo(m + Math.cos(a) * r, m - 22 + Math.sin(a) * r)
  }
  g.fill()
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = ANISO
  return t
}

export function Patches({ player }: { player: React.RefObject<RoverPose> }) {
  const { disc, column, base } = useMemo(() => {
    const map = badge()
    const disc = new THREE.InstancedMesh(
      new THREE.CircleGeometry(SIZE / 2, 40),
      new THREE.MeshStandardMaterial({
        map,
        metalness: 0.35,
        roughness: 0.45,
        side: THREE.DoubleSide,
        emissive: new THREE.Color('#ffcf73'),
        emissiveMap: map,
        emissiveIntensity: 0.25,
      }),
      PATCHES.length,
    )
    const column = new THREE.InstancedMesh(
      new THREE.CylinderGeometry(0.35, 0.35, 6, 16, 1, true).translate(0, 3, 0),
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        vertexShader: `varying float vY; varying float vD; void main() { vY = position.y / 6.0; vec4 mv = modelViewMatrix * instanceMatrix * vec4(position, 1.0); vD = -mv.z; gl_Position = projectionMatrix * mv; }`,
        fragmentShader: `varying float vY; varying float vD; void main() {
  // Only from close by (it's a hidden thing): gone past ~45 m.
  float a = (1.0 - vY) * (1.0 - smoothstep(20.0, 45.0, vD)) * 0.32;
  gl_FragColor = vec4(vec3(1.0, 0.78, 0.4) * a, 1.0);
}`,
      }),
      PATCHES.length,
    )
    disc.frustumCulled = column.frustumCulled = false
    const base = PATCHES.map(([x, z]) => {
      const p = chartPoint(x, z)
      return {
        p,
        q: frameQuaternion(frameAt(p)),
        up: p
          .clone()
          .sub(chartPoint(x, z, -1))
          .normalize(),
      }
    })
    return { disc, column, base }
  }, [])
  const m = useMemo(
    () => ({
      m: new THREE.Matrix4(),
      q: new THREE.Quaternion(),
      spin: new THREE.Quaternion(),
      p: new THREE.Vector3(),
      s: new THREE.Vector3(),
      y: new THREE.Vector3(0, 1, 0),
    }),
    [],
  )

  useFrame(({ clock }) => {
    const t = clock.elapsedTime
    const found = usePatches.getState().found
    const pl = player.current
    for (let i = 0; i < base.length; i++) {
      const b = base[i]
      const gone = found.includes(i)
      if (!gone && pl.ready && pl.position.distanceTo(b.p) < REACH + 0.8) {
        usePatches.getState().find(i)
        sting('passed')
      }
      // near one (45 m): its column grows and pulses, and the word for it once
      const d = pl.ready ? pl.position.distanceTo(b.p) : 1e9
      const near = gone ? 0 : 1 - THREE.MathUtils.smoothstep(d, 18, 45)
      if (near > 0.05 && !glinted.has(i)) {
        glinted.add(i)
        callout('GLINT!', 'pink', { size: 0.75, gap: 4 })
      }
      m.s.setScalar(gone ? 0 : 1)
      m.p.copy(b.p).addScaledVector(b.up, 1.05 + 0.12 * Math.sin(t * 1.6 + i))
      m.spin.setFromAxisAngle(m.y, t * 1.2 + i)
      m.q.copy(b.q).multiply(m.spin)
      disc.setMatrixAt(i, m.m.compose(m.p, m.q, m.s))
      m.s.set(gone ? 0 : 1 + near * 0.6, gone ? 0 : 1 + near * (1.8 + 0.5 * Math.sin(t * 5)), gone ? 0 : 1 + near * 0.6)
      column.setMatrixAt(i, m.m.compose(b.p, b.q, m.s))
    }
    disc.instanceMatrix.needsUpdate = true
    column.instanceMatrix.needsUpdate = true
  })
  return (
    <>
      <primitive object={disc} />
      <primitive object={column} />
    </>
  )
}
