import { useEffect, useMemo } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { CuboidCollider, CylinderCollider, RigidBody } from '@react-three/rapier'
import * as THREE from 'three'
import { HOLO } from './figurePlace'
import { U0 } from './layout'
import { heartOpen, useMaze } from '../../stores/maze'
import { useCave } from '../../stores/cave'
import { controls } from '../../systems/input/controls'
import { messagePlaying, playMessage, stopMessage } from './heartMessage'

/**
 * The machine at the Heart Hall's middle, under the Heart: a stepped dais of dark machined metal, four curved
 * pylons leaning in over it, an emitter lens at its centre throwing a cone of light up, and the owner standing in
 * it as a hologram (OwnerFigure.tsx, at HOLO). Round it, a ring of eight consoles with glowing script on their
 * faces, and heavy conduits running from the pylons across the floor out to the hall's walls; a thin beam of
 * the Heart's light comes down into the lens. All original geometry, made here.
 *
 * Lit without lamps (the caves bake their light; a real light would recompile every rock material): the metal's
 * own shading takes the Heart's glow from above and the emitter's from the middle, by hand in the shader, so it
 * reads as lit by them from every side the rover sees it.
 */
const HEART_Y = 18

/** Metal lit by the Heart (above the middle) and the emitter (at the middle): a standard material, its emission
 * the light those two would throw on it. */
function litMetal(color: number, rough: number, metal: number) {
  const m = new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal })
  m.onBeforeCompile = (s) => {
    // (world positions: the caves' origin U0 plus the hall's frame)
    s.uniforms.uHeart = { value: new THREE.Vector3(U0[0] + HOLO[0], U0[1] + HEART_Y, U0[2] + HOLO[2]) }
    s.uniforms.uLens = { value: new THREE.Vector3(U0[0] + HOLO[0], U0[1] + HOLO[1] + 0.5, U0[2] + HOLO[2]) }
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vHP;\nvarying vec3 vHN;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvHP = (modelMatrix * vec4(position, 1.0)).xyz;\nvHN = normalize(mat3(modelMatrix) * normal);')
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform vec3 uHeart;\nuniform vec3 uLens;\nvarying vec3 vHP;\nvarying vec3 vHN;')
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
{
  vec3 n = normalize(vHN);
  vec3 toH = uHeart - vHP; float dH = length(toH);
  vec3 toL = uLens - vHP; float dL = length(toL);
  float h = max(dot(n, toH / dH), 0.0) * 260.0 / (dH * dH + 40.0);
  float l = max(dot(n, toL / dL), 0.0) * 30.0 / (dL * dL + 6.0);
  // (a little wrap and a cold bounce from the floor, so no side goes dead black)
  float amb = 0.05 + 0.04 * (1.0 - n.y);
  totalEmissiveRadiance += diffuseColor.rgb * (vec3(0.85, 1.0, 0.55) * h + vec3(0.35, 0.8, 1.2) * l + amb);
}`,
      )
  }
  m.customProgramCacheKey = () => 'holo-metal'
  return m
}

/** The consoles' faces: rows of a glowing script, scrolling slowly (unlit). */
function screenMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 } },
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `
uniform float uTime;
varying vec2 vUv;
float h(vec2 p){ return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5); }
void main(){
  vec2 g = vec2(vUv.x * 10.0, vUv.y * 16.0 + uTime * 0.6);
  vec2 c = floor(g), f = fract(g);
  float on = step(0.45, h(c)) * step(0.12, f.x) * step(f.x, 0.82) * step(0.2, f.y) * step(f.y, 0.75);
  float glyph = on * step(0.35, h(c + floor(f * 3.0)));
  float edge = smoothstep(0.0, 0.03, vUv.x) * smoothstep(0.0, 0.03, 1.0 - vUv.x) * smoothstep(0.0, 0.03, vUv.y) * smoothstep(0.0, 0.03, 1.0 - vUv.y);
  float scan = 0.75 + 0.25 * sin(vUv.y * 140.0 - uTime * 4.0);
  vec3 col = vec3(0.25, 0.85, 1.4) * (0.08 + glyph * 1.3) * scan * edge;
  gl_FragColor = vec4(col, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`,
  })
}

/** Light in the air (the emitter's cone, the beam from the Heart): additive, brighter toward its axis. */
function beamMaterial(color: THREE.Color, k: number) {
  return new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uCol: { value: color }, uK: { value: k } },
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    vertexShader: `varying vec2 vUv; varying vec3 vN; varying vec3 vV;
void main(){ vUv = uv; vec4 mv = modelViewMatrix * vec4(position, 1.0); vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `uniform float uTime; uniform vec3 uCol; uniform float uK; varying vec2 vUv; varying vec3 vN; varying vec3 vV;
void main(){
  float rim = pow(abs(dot(normalize(vN), normalize(vV))), 1.6);
  float along = smoothstep(0.0, 0.12, vUv.y) * (1.0 - smoothstep(0.7, 1.0, vUv.y));
  float flick = 0.85 + 0.15 * sin(uTime * 7.0 + vUv.y * 30.0);
  gl_FragColor = vec4(uCol * rim * along * flick * uK, 1.0);
}`,
  })
}

const NEAR = 30 // m from the machine's middle (the camera): the message plays

export function HoloMachine() {
  const camera = useThree((s) => s.camera)
  const kit = useMemo(() => {
    const dark = litMetal(0x1a1d22, 0.38, 0.85)
    const steel = litMetal(0x5b6068, 0.3, 0.9)
    const rubber = litMetal(0x0d0e10, 0.8, 0.1)
    const glow = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.5, 1.8, 2.6) })
    const amber = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.4, 1.3, 0.45) })
    const screen = screenMaterial()
    const cone = beamMaterial(new THREE.Color(0.25, 0.75, 1.2), 0.22) // (faint: the figure in it must read)
    const beam = beamMaterial(new THREE.Color(0.8, 1.2, 0.5), 0.6)
    // the dais: three tiers, chamfered (a lathe), with a glowing inlay ring on each riser
    const tier = (r: number, h: number) =>
      new THREE.LatheGeometry(
        [new THREE.Vector2(0, 0), new THREE.Vector2(r, 0), new THREE.Vector2(r, h - 0.08), new THREE.Vector2(r - 0.08, h), new THREE.Vector2(0, h)],
        72,
      )
    const geo = {
      t1: tier(9, 0.5),
      t2: tier(7, 0.5),
      t3: tier(5.2, 0.55),
      inlay: new THREE.TorusGeometry(1, 0.035, 6, 96),
      lensRing: new THREE.TorusGeometry(1.9, 0.28, 16, 64),
      lens: new THREE.CircleGeometry(1.7, 48),
      cone: new THREE.CylinderGeometry(3.2, 1.6, 11, 48, 1, true),
      beam: new THREE.CylinderGeometry(0.22, 0.4, HEART_Y - 6 - 1.6, 16, 1, true),
      // a pylon: a curved blade leaning in (a swept box along an arc)
      pylon: (() => {
        const pts: THREE.Vector3[] = []
        for (let i = 0; i <= 12; i++) {
          const t = i / 12
          pts.push(new THREE.Vector3(-Math.sin(t * 1.15) * 3.6, t * 9.5, 0))
        }
        const path = new THREE.CatmullRomCurve3(pts)
        const shape = new THREE.Shape()
        shape.moveTo(-0.32, -0.5)
        shape.lineTo(0.32, -0.5)
        shape.lineTo(0.22, 0.5)
        shape.lineTo(-0.22, 0.5)
        shape.closePath()
        return new THREE.ExtrudeGeometry(shape, { steps: 40, extrudePath: path, bevelEnabled: false })
      })(),
      node: new THREE.SphereGeometry(0.42, 20, 14),
      nodeRing: new THREE.TorusGeometry(0.6, 0.08, 8, 32),
      console: new THREE.BoxGeometry(2.6, 2.2, 0.9),
      consoleTop: new THREE.BoxGeometry(2.9, 0.18, 1.3),
      screen: new THREE.PlaneGeometry(2.2, 1.5),
      conduit: new THREE.CylinderGeometry(0.42, 0.42, 1, 18, 1, true),
      clamp: new THREE.CylinderGeometry(0.56, 0.56, 0.35, 18),
    }
    return { mats: { dark, steel, rubber, glow, amber, screen, cone, beam }, geo }
  }, [])
  useEffect(
    () => () => {
      Object.values(kit.mats).forEach((m) => m.dispose())
      Object.values(kit.geo).forEach((g) => g.dispose())
    },
    [kit],
  )
  // E at the hologram: the message again
  useEffect(
    () =>
      controls.onPress((a) => {
        if (a === 'interact' && useMaze.getState().holoHere) void playMessage()
      }),
    [],
  )
  useEffect(() => () => stopMessage(), [])
  const heard = useMemo(() => ({ v: false }), [])
  useFrame(({ clock }) => {
    const t = clock.elapsedTime
    // the message: once, the first time the rover comes to it with the Heart open; E for it again
    const d = Math.hypot(camera.position.x - U0[0] - HOLO[0], camera.position.z - U0[2] - HOLO[2])
    const below = useCave.getState().phase === 'below' && Math.abs(camera.position.y - U0[1]) < 30
    const near = below && d < NEAR && heartOpen(useMaze.getState().awake)
    if (near && !heard.v) {
      heard.v = true
      void playMessage()
    }
    if (!below && messagePlaying()) stopMessage()
    const here = near && !messagePlaying()
    if (here !== useMaze.getState().holoHere) useMaze.setState({ holoHere: here })
    kit.mats.screen.uniforms.uTime.value = t
    kit.mats.cone.uniforms.uTime.value = t
    kit.mats.beam.uniforms.uTime.value = t
  })

  const [cx, , cz] = HOLO
  const { geo, mats } = kit
  const pylons = [0, 1, 2, 3].map((i) => (i / 4) * Math.PI * 2 + Math.PI / 4)
  const consoles = [0, 1, 2, 3, 4, 5, 6, 7].map((i) => (i / 8) * Math.PI * 2 + Math.PI / 8)
  // the conduits: from each pylon's foot out across the floor (each a few straight runs with clamps)
  const conduits = pylons.map((a) => {
    const runs: { p: [number, number, number]; len: number; a: number }[] = []
    const r0 = 9.4,
      r1 = 46
    runs.push({ p: [Math.cos(a) * ((r0 + r1) / 2), 0.42, Math.sin(a) * ((r0 + r1) / 2)], len: r1 - r0, a })
    return runs
  })
  return (
    <group position={[cx, 0, cz]}>
      {/* the dais */}
      <mesh geometry={geo.t1} material={mats.dark} />
      <mesh geometry={geo.t2} material={mats.steel} position-y={0.5} />
      <mesh geometry={geo.t3} material={mats.dark} position-y={1.0} />
      {[
        [9.01, 0.25],
        [7.01, 0.75],
        [5.21, 1.27],
      ].map(([r, y]) => (
        <mesh key={r} geometry={geo.inlay} material={mats.glow} rotation-x={Math.PI / 2} position-y={y} scale={[r, r, 1]} />
      ))}
      {/* the emitter */}
      <mesh geometry={geo.lensRing} material={mats.steel} rotation-x={Math.PI / 2} position-y={1.62} />
      <mesh geometry={geo.lens} material={mats.glow} rotation-x={-Math.PI / 2} position-y={1.6} />
      <mesh geometry={geo.cone} material={mats.cone} position-y={1.6 + 5.5} />
      {/* the Heart's light coming down into it */}
      <mesh geometry={geo.beam} material={mats.beam} position-y={1.6 + (HEART_Y - 6 - 1.6) / 2} />
      {/* the pylons, leaning in, a node at each tip */}
      {pylons.map((a) => (
        <group key={a} rotation-y={-a} position={[Math.cos(a) * 7.6, 0.5, Math.sin(a) * 7.6]}>
          <mesh geometry={geo.pylon} material={mats.dark} />
          <group position={[-Math.sin(1.15) * 3.6, 9.5, 0]}>
            <mesh geometry={geo.node} material={mats.glow} />
            <mesh geometry={geo.nodeRing} material={mats.steel} rotation-y={Math.PI / 2} />
          </group>
          {/* a warning light at its foot */}
          <mesh geometry={geo.node} material={mats.amber} position={[0.6, 0.6, 0]} scale={0.3} />
        </group>
      ))}
      {/* the consoles, in a ring, facing in */}
      {consoles.map((a) => (
        <group key={a} position={[Math.cos(a) * 15, 0, Math.sin(a) * 15]} rotation-y={-a - Math.PI / 2}>
          <mesh geometry={geo.console} material={mats.dark} position-y={1.1} />
          <mesh geometry={geo.consoleTop} material={mats.steel} position-y={2.29} />
          <mesh geometry={geo.screen} material={mats.screen} position={[0, 1.25, 0.46]} />
        </group>
      ))}
      {/* the conduits */}
      {conduits.flat().map((c, i) => (
        <group key={i} position={c.p} rotation-y={-c.a}>
          <mesh geometry={geo.conduit} material={mats.rubber} rotation-z={Math.PI / 2} scale={[1, c.len, 1]} />
          {Array.from({ length: Math.floor(c.len / 6) }, (_, k) => (
            <mesh key={k} geometry={geo.clamp} material={mats.steel} rotation-z={Math.PI / 2} position-x={-c.len / 2 + 3 + k * 6} />
          ))}
        </group>
      ))}
      {/* what the rover meets: the dais, the pylons' feet, the consoles (the conduits it drives over) */}
      <RigidBody type="fixed" colliders={false}>
        <CylinderCollider args={[0.75, 9]} position={[0, 0.75, 0]} />
        {pylons.map((a) => (
          <CuboidCollider key={a} args={[0.5, 3, 0.6]} position={[Math.cos(a) * 7.6, 3, Math.sin(a) * 7.6]} />
        ))}
        {consoles.map((a) => (
          <CuboidCollider key={a} args={[1.3, 1.2, 0.5]} position={[Math.cos(a) * 15, 1.2, Math.sin(a) * 15]} rotation={[0, -a - Math.PI / 2, 0]} />
        ))}
      </RigidBody>
    </group>
  )
}
