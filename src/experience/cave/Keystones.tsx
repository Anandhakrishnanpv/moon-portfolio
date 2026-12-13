import { useEffect, useMemo, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { CuboidCollider, CylinderCollider, RigidBody } from '@react-three/rapier'
import * as THREE from 'three'
import { allAwake, useMaze } from '../../stores/maze'
import { KEY_CHAMBERS, keyStonePos, trail, VEILS } from './maze'
import { U0 } from './layout'
import { caveVoice } from '../../systems/audio/caveVoices'

/**
 * The maze's puzzle in the caves (maze.ts): the three keystones, their trails and the veils over the Heart's ways
 * in. A keystone: a dark standing stone in a dead end, its script glowing a dull violet, a ring of rock hanging
 * over it. Drive within WAKE_R and it wakes: the script and ring go bright cyan, the ring turns, and its trail
 * lights along the floor (a pulse running down it toward the Heart). With all three awake the veils fade and
 * their walls go. The trails are one instanced mesh (dark studs until woken); the veils, a shader each.
 */
const WAKE_R = 9
const STUD = new THREE.CylinderGeometry(0.22, 0.28, 0.08, 10)
const DIM = new THREE.Color(0.06, 0.05, 0.08)
const LIT = new THREE.Color(0.35, 1.3, 2.0)

const veilMat = () =>
  new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uOpen: { value: 0 } },
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `uniform float uTime; uniform float uOpen; varying vec2 vUv;
float h(vec2 p){ return fract(sin(dot(p, vec2(12.9, 78.2))) * 43758.5); }
float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f); return mix(mix(h(i), h(i+vec2(1,0)), f.x), mix(h(i+vec2(0,1)), h(i+vec2(1,1)), f.x), f.y); }
void main(){
  vec2 p = vUv * vec2(6.0, 4.0);
  float w = n(p + vec2(0.0, uTime * 0.35)) * 0.6 + n(p * 2.7 - vec2(uTime * 0.5, 0.0)) * 0.4;
  float bands = 0.5 + 0.5 * sin(vUv.y * 40.0 + w * 8.0 - uTime * 2.0);
  float edge = smoothstep(0.0, 0.08, vUv.x) * smoothstep(0.0, 0.08, 1.0 - vUv.x) * smoothstep(0.0, 0.05, vUv.y) * smoothstep(0.0, 0.1, 1.0 - vUv.y);
  float a = (0.18 + 0.5 * w * bands) * edge * (1.0 - uOpen);
  gl_FragColor = vec4(vec3(0.55, 0.3, 1.2) * a, 1.0);
}`,
  })

export function Keystones() {
  const camera = useThree((s) => s.camera)
  const awake = useMaze((s) => s.awake)
  const open = allAwake(awake)
  const kit = useMemo(() => {
    const stone = new THREE.MeshStandardMaterial({ color: 0x15141a, roughness: 0.55, metalness: 0.2 })
    const ring = new THREE.MeshStandardMaterial({ color: 0x1b1a20, roughness: 0.7, metalness: 0.1 })
    const glyph = KEY_CHAMBERS.map(() => new THREE.MeshBasicMaterial({ color: DIM.clone() }))
    const geo = {
      stone: new THREE.CylinderGeometry(0.9, 1.25, 6, 6),
      cap: new THREE.ConeGeometry(0.9, 1.2, 6),
      band: new THREE.CylinderGeometry(0.96, 1.0, 0.18, 6, 1, true),
      ring: new THREE.TorusGeometry(2.4, 0.22, 8, 40),
      veil: new THREE.PlaneGeometry(1, 1, 1, 1),
    }
    // the trails: every stud of all three, one instanced mesh; which keystone each belongs to
    const trails = KEY_CHAMBERS.map((c) => trail(c, 4.5))
    const count = trails.reduce((n, t) => n + t.length, 0)
    const studMat = new THREE.MeshBasicMaterial({ color: 0xffffff })
    const studs = new THREE.InstancedMesh(STUD, studMat, count)
    const owner = new Uint8Array(count)
    const along = new Float32Array(count)
    const m = new THREE.Matrix4()
    let k = 0
    trails.forEach((t, i) =>
      t.forEach((p, j) => {
        m.makeTranslation(p[0], p[1] + 0.05, p[2])
        studs.setMatrixAt(k, m)
        studs.setColorAt(k, DIM)
        owner[k] = i
        along[k] = j
        k++
      }),
    )
    studs.instanceMatrix.needsUpdate = true
    studs.frustumCulled = false
    studs.userData.noCollide = true
    const veils = VEILS.map(() => veilMat())
    return { stone, ring, glyph, geo, studs, studMat, owner, along, veils }
  }, [])
  useEffect(
    () => () => {
      kit.stone.dispose()
      kit.ring.dispose()
      kit.glyph.forEach((g) => g.dispose())
      Object.values(kit.geo).forEach((g) => g.dispose())
      kit.studs.dispose()
      kit.studMat.dispose()
      kit.veils.forEach((v) => v.dispose())
    },
    [kit],
  )
  const rings = useRef<(THREE.Mesh | null)[]>([])
  const cam = useMemo(() => new THREE.Vector3(), [])
  const col = useMemo(() => new THREE.Color(), [])
  const open01 = useRef(open ? 1 : 0)
  useFrame(({ clock }, dt) => {
    const t = clock.elapsedTime
    const st = useMaze.getState()
    cam.copy(camera.position).sub(U0v)
    KEY_CHAMBERS.forEach((c, i) => {
      const p = keyStonePos(c)
      if (!st.awake[i] && Math.hypot(cam.x - p[0], cam.z - p[2]) < WAKE_R + 6 && Math.abs(cam.y - p[1]) < 12) {
        st.wake(i)
        const n = useMaze.getState().awake.filter(Boolean).length
        caveVoice('wake')
        useMaze.setState({ caption: n < 3 ? `Keystone ${n} of 3 awake. Its light runs to the Heart.` : 'All three keystones awake. The Heart is open.' })
        setTimeout(() => useMaze.setState({ caption: null }), 5000)
      }
      const on = useMaze.getState().awake[i]
      kit.glyph[i].color.copy(on ? LIT : DIM).multiplyScalar(on ? 0.8 + 0.2 * Math.sin(t * 2 + i) : 1)
      const r = rings.current[i]
      if (r) {
        r.rotation.z += dt * (on ? 0.6 : 0.05)
        r.position.y = 7.4 + Math.sin(t * 0.7 + i) * (on ? 0.25 : 0.08)
      }
    })
    // the trails: lit studs, a pulse running down each toward the Heart
    for (let k = 0; k < kit.owner.length; k++) {
      if (!st.awake[kit.owner[k]]) continue
      const pulse = Math.max(0, Math.sin((kit.along[k] * 0.35 - t * 3.2) % (Math.PI * 2)))
      col.copy(LIT).multiplyScalar(0.55 + 0.9 * pulse ** 6)
      kit.studs.setColorAt(k, col)
    }
    if (kit.studs.instanceColor) kit.studs.instanceColor.needsUpdate = true
    open01.current = Math.min(1, Math.max(0, open01.current + (allAwake(st.awake) ? dt * 0.4 : -1)))
    kit.veils.forEach((v) => {
      v.uniforms.uTime.value = t
      v.uniforms.uOpen.value = open01.current
    })
  })
  return (
    <>
      <primitive object={kit.studs} />
      {KEY_CHAMBERS.map((c, i) => {
        const p = keyStonePos(c)
        return (
          <group key={c.id} position={p}>
            <mesh geometry={kit.geo.stone} material={kit.stone} position-y={3} />
            <mesh geometry={kit.geo.cap} material={kit.stone} position-y={6.6} />
            {[1.4, 2.6, 3.8, 5.0].map((y) => (
              <mesh key={y} geometry={kit.geo.band} material={kit.glyph[i]} position-y={y} />
            ))}
            <mesh ref={(m) => void (rings.current[i] = m)} geometry={kit.geo.ring} material={kit.ring} rotation-x={Math.PI / 2.4} position-y={7.4} />
            <RigidBody type="fixed" colliders={false}>
              <CylinderCollider args={[3, 1.2]} position={[0, 3, 0]} />
            </RigidBody>
          </group>
        )
      })}
      {VEILS.map((v, i) => (
        <group key={i} position={v.p} rotation-y={v.yaw}>
          {open01.current < 1 && <mesh geometry={kit.geo.veil} material={kit.veils[i]} scale={[v.w * 2, v.h, 1]} position-y={v.h / 2} />}
          {!open && (
            <RigidBody type="fixed" colliders={false}>
              <CuboidCollider args={[v.w, v.h / 2, 0.4]} position={[0, v.h / 2, 0]} />
            </RigidBody>
          )}
        </group>
      ))}
    </>
  )
}
const U0v = new THREE.Vector3(...U0)
